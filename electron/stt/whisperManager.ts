import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { TranscriptionPriority, WhisperModelId, WhisperStatus, WhisperTask } from '../shared/types';

interface QueuedTask {
  id: number;
  priority: TranscriptionPriority;
  modelId: WhisperModelId;
  language: string;
  task?: WhisperTask;
  initialPrompt?: string;
  audio: Float32Array;
  resolve: (value: string) => void;
  reject: (reason?: unknown) => void;
}

interface ActiveCall {
  id: number;
  priority: TranscriptionPriority;
  resolve: (value: string) => void;
  reject: (reason?: unknown) => void;
}

interface WorkerMessage {
  type?: string;
  status?: WhisperStatus;
  id?: number;
  ok?: boolean;
  text?: string;
  error?: string;
}

interface WorkerLane {
  role: 'primary' | 'live';
  worker: Worker | null;
  activeCall: ActiveCall | null;
  queuedTasks: QueuedTask[];
  initPending: Map<number, { resolve: () => void; reject: (err: unknown) => void }>;
  maxThreads: number;
  quiet: boolean;
}

/**
 * Maps any selected Whisper model to its matching ultra-fast Tiny live-preview counterpart.
 */
export function resolveLiveModelId(primaryModelId: WhisperModelId): WhisperModelId {
  return primaryModelId.endsWith('.en')
    ? 'onnx-community/whisper-tiny.en'
    : 'onnx-community/whisper-tiny';
}

export class WhisperManager {
  private nextId = 1;
  private readonly workerPath: string;
  private readonly cacheDir: string;
  private status: WhisperStatus;
  private readonly onStatusChange: (status: WhisperStatus) => void;

  private readonly primaryLane: WorkerLane;
  private readonly liveLane: WorkerLane;
  private dualEngineEnabled = false;
  private liveModelReadyFor: WhisperModelId | null = null;
  private liveWarmPromise: Promise<void> | null = null;
  private liveWarmFailedFor: WhisperModelId | null = null;

  constructor(options: {
    workerPath: string;
    cacheDir: string;
    initialModelId: WhisperModelId;
    dualEngineEnabled?: boolean;
    onStatusChange: (status: WhisperStatus) => void;
  }) {
    this.workerPath = options.workerPath;
    this.cacheDir = options.cacheDir;
    this.dualEngineEnabled = Boolean(options.dualEngineEnabled);
    this.onStatusChange = options.onStatusChange;

    const totalCpus = os.cpus().length || 4;
    this.primaryLane = {
      role: 'primary',
      worker: null,
      activeCall: null,
      queuedTasks: [],
      initPending: new Map(),
      maxThreads: Math.min(8, Math.max(2, Math.floor(totalCpus * 0.75))),
      quiet: false,
    };
    this.liveLane = {
      role: 'live',
      worker: null,
      activeCall: null,
      queuedTasks: [],
      initPending: new Map(),
      maxThreads: Math.min(4, Math.max(2, Math.floor(totalCpus * 0.4))),
      quiet: true,
    };

    const cached = this.isModelCached(options.initialModelId);
    this.status = {
      state: 'uninitialized',
      modelId: options.initialModelId,
      progress: cached ? 100 : 0,
      message: cached ? 'Offline Whisper cached locally' : 'Offline Whisper not downloaded yet',
      isCached: cached,
    };
  }

  public isModelCached(modelId: WhisperModelId): boolean {
    try {
      const modelDir = path.join(this.cacheDir, ...modelId.split('/'));
      return fs.existsSync(modelDir) && fs.readdirSync(modelDir).length > 0;
    } catch {
      return false;
    }
  }

  public getStatus(): WhisperStatus {
    return this.status;
  }

  public isLiveEngineReady(): boolean {
    if (!this.dualEngineEnabled) return true;
    const liveModelId = resolveLiveModelId(this.status.modelId);
    return liveModelId === this.status.modelId || this.liveModelReadyFor === liveModelId;
  }

  public setDualEngineEnabled(enabled: boolean): void {
    this.dualEngineEnabled = enabled;
    if (enabled && this.status.state === 'ready') {
      this.warmLiveEngine(this.status.modelId);
    }
  }

  private pumpLane(lane: WorkerLane): void {
    if (lane.activeCall || lane.queuedTasks.length === 0) return;

    const next = lane.queuedTasks.shift();
    if (!next) return;

    const worker = this.ensureLaneWorker(lane);
    lane.activeCall = {
      id: next.id,
      priority: next.priority,
      resolve: next.resolve,
      reject: next.reject,
    };

    // Copy into an isolated ArrayBuffer before zero-copy transfer to worker thread
    const transferable = new Float32Array(next.audio);
    worker.postMessage(
      {
        id: next.id,
        type: 'transcribe',
        modelId: next.modelId,
        cacheDir: this.cacheDir,
        audio: transferable,
        language: next.language,
        priority: next.priority,
        task: next.task,
        initialPrompt: next.initialPrompt,
      },
      [transferable.buffer]
    );
  }

  private ensureLaneWorker(lane: WorkerLane): Worker {
    if (lane.worker) return lane.worker;

    fs.mkdirSync(this.cacheDir, { recursive: true });
    const worker = new Worker(this.workerPath, {
      workerData: {
        role: lane.role,
        maxThreads: lane.maxThreads,
        quiet: lane.quiet,
      },
    });

    worker.on('message', (msg: WorkerMessage) => {
      if (msg.type === 'status' && msg.status && lane.role === 'primary') {
        this.status = msg.status;
        this.onStatusChange(msg.status);
        return;
      }

      if (typeof msg.id !== 'number') return;

      const initCall = lane.initPending.get(msg.id);
      if (initCall) {
        lane.initPending.delete(msg.id);
        if (msg.ok) initCall.resolve();
        else initCall.reject(new Error(msg.error || 'Whisper init failed'));
        return;
      }

      if (lane.activeCall && lane.activeCall.id === msg.id) {
        const done = lane.activeCall;
        lane.activeCall = null;
        if (msg.ok) done.resolve(msg.text ?? '');
        else done.reject(new Error(msg.error || 'Whisper worker failed'));
        this.pumpLane(lane);
      }
    });

    worker.on('error', (err) => {
      if (lane.role === 'primary') {
        const errStatus: WhisperStatus = {
          state: 'error',
          modelId: this.status.modelId,
          progress: 0,
          message: `Whisper worker error: ${err.message}`,
          isCached: false,
        };
        this.status = errStatus;
        this.onStatusChange(errStatus);
      } else {
        this.liveModelReadyFor = null;
      }

      for (const call of lane.initPending.values()) {
        call.reject(err);
      }
      lane.initPending.clear();
      if (lane.activeCall) {
        lane.activeCall.reject(err);
        lane.activeCall = null;
      }
      for (const task of lane.queuedTasks) {
        task.reject(err);
      }
      lane.queuedTasks = [];
      lane.worker = null;
    });

    worker.on('exit', () => {
      lane.worker = null;
      lane.activeCall = null;
      if (lane.role === 'live') {
        this.liveModelReadyFor = null;
      }
    });

    lane.worker = worker;
    return worker;
  }

  private async initLaneModel(lane: WorkerLane, modelId: WhisperModelId): Promise<void> {
    const id = this.nextId++;
    const worker = this.ensureLaneWorker(lane);
    await new Promise<void>((resolve, reject) => {
      lane.initPending.set(id, { resolve, reject });
      worker.postMessage({
        id,
        type: 'init',
        modelId,
        cacheDir: this.cacheDir,
      });
    });
  }

  /**
   * Silently pre-warms the Tiny live-stream engine in a dedicated low-thread worker
   * without disturbing the primary model's status UI.
   */
  private warmLiveEngine(primaryModelId: WhisperModelId): void {
    const liveModelId = resolveLiveModelId(primaryModelId);
    if (liveModelId === primaryModelId) return;
    if (this.liveModelReadyFor === liveModelId || this.liveWarmFailedFor === liveModelId) return;
    if (this.liveWarmPromise) return;

    this.liveWarmPromise = this.initLaneModel(this.liveLane, liveModelId)
      .then(() => {
        this.liveModelReadyFor = liveModelId;
        this.liveWarmFailedFor = null;
      })
      .catch(() => {
        // Keep primary interim fallback if Tiny cannot be fetched offline
        this.liveWarmFailedFor = liveModelId;
      })
      .finally(() => {
        this.liveWarmPromise = null;
      });
  }

  public async initModel(modelId: WhisperModelId): Promise<WhisperStatus> {
    this.liveWarmFailedFor = null;
    await this.initLaneModel(this.primaryLane, modelId);
    if (this.dualEngineEnabled) {
      this.warmLiveEngine(modelId);
    }
    return this.status;
  }

  private enqueueLatestInterimOnLane(
    lane: WorkerLane,
    audio: Float32Array,
    modelId: WhisperModelId,
    language: string,
    initialPrompt?: string,
    task?: WhisperTask
  ): Promise<string> {
    // Replace any waiting interim snapshot with the newest audio so live text never lags behind
    if (lane.queuedTasks.length > 0) {
      const kept: QueuedTask[] = [];
      for (const taskItem of lane.queuedTasks) {
        if (taskItem.priority === 'interim') {
          taskItem.resolve('');
        } else {
          kept.push(taskItem);
        }
      }
      lane.queuedTasks = kept;
    }

    const id = this.nextId++;
    return new Promise<string>((resolve, reject) => {
      lane.queuedTasks.push({
        id,
        priority: 'interim',
        modelId,
        language,
        task,
        initialPrompt,
        audio,
        resolve,
        reject,
      });
      this.pumpLane(lane);
    });
  }

  public async transcribe(
    audio: Float32Array,
    modelId: WhisperModelId,
    language: string,
    priority: TranscriptionPriority = 'final',
    initialPrompt?: string,
    task?: WhisperTask
  ): Promise<string> {
    const liveModelId = resolveLiveModelId(modelId);

    if (priority === 'interim') {
      // Optional Dual-Engine live lane: runs concurrently with primary chunk/final work
      if (this.dualEngineEnabled && liveModelId !== modelId) {
        if (this.liveModelReadyFor === liveModelId) {
          return this.enqueueLatestInterimOnLane(
            this.liveLane,
            audio,
            liveModelId,
            language,
            initialPrompt,
            task
          );
        }
        this.warmLiveEngine(modelId);
      }

      // Exact Live mode (default) or Dual-Engine fallback: run on accurate primary model when idle
      if (this.primaryLane.activeCall !== null || this.primaryLane.queuedTasks.length > 0) {
        return '';
      }
      return this.enqueueLatestInterimOnLane(
        this.primaryLane,
        audio,
        modelId,
        language,
        initialPrompt,
        task
      );
    }

    // Drop any queued interim tasks on the primary lane immediately when a real chunk or final arrives
    if (this.primaryLane.queuedTasks.length > 0) {
      const dropped: QueuedTask[] = [];
      this.primaryLane.queuedTasks = this.primaryLane.queuedTasks.filter((t) => {
        if (t.priority === 'interim') {
          dropped.push(t);
          return false;
        }
        return true;
      });
      for (const d of dropped) {
        d.resolve('');
      }
    }

    const id = this.nextId++;
    return new Promise<string>((resolve, reject) => {
      this.primaryLane.queuedTasks.push({
        id,
        priority,
        modelId,
        language,
        task,
        initialPrompt,
        audio,
        resolve,
        reject,
      });
      this.pumpLane(this.primaryLane);
    });
  }

  private disposeLane(lane: WorkerLane): void {
    if (lane.worker) {
      lane.worker.terminate().catch(() => undefined);
      lane.worker = null;
    }
    lane.initPending.clear();
    lane.activeCall = null;
    lane.queuedTasks = [];
  }

  public dispose(): void {
    this.disposeLane(this.primaryLane);
    this.disposeLane(this.liveLane);
    this.liveModelReadyFor = null;
    this.liveWarmPromise = null;
  }
}
