import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { TranscriptionPriority, WhisperModelId, WhisperStatus } from '../shared/types';

interface QueuedTask {
  id: number;
  priority: TranscriptionPriority;
  modelId: WhisperModelId;
  language: string;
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

export class WhisperManager {
  private worker: Worker | null = null;
  private nextId = 1;
  private activeCall: ActiveCall | null = null;
  private queuedTasks: QueuedTask[] = [];
  private initPending = new Map<number, { resolve: () => void; reject: (err: unknown) => void }>();

  private readonly workerPath: string;
  private readonly cacheDir: string;
  private status: WhisperStatus;
  private readonly onStatusChange: (status: WhisperStatus) => void;

  constructor(options: {
    workerPath: string;
    cacheDir: string;
    initialModelId: WhisperModelId;
    onStatusChange: (status: WhisperStatus) => void;
  }) {
    this.workerPath = options.workerPath;
    this.cacheDir = options.cacheDir;
    this.onStatusChange = options.onStatusChange;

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

  private pumpQueue(): void {
    if (this.activeCall || this.queuedTasks.length === 0) return;

    const next = this.queuedTasks.shift();
    if (!next) return;

    const worker = this.ensureWorker();
    this.activeCall = {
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
        initialPrompt: next.initialPrompt,
      },
      [transferable.buffer]
    );
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;

    fs.mkdirSync(this.cacheDir, { recursive: true });
    const worker = new Worker(this.workerPath);

    worker.on(
      'message',
      (msg: { type?: string; status?: WhisperStatus; id?: number; ok?: boolean; text?: string; error?: string }) => {
        if (msg.type === 'status' && msg.status) {
          this.status = msg.status;
          this.onStatusChange(msg.status);
          return;
        }

        if (typeof msg.id === 'number') {
          const initCall = this.initPending.get(msg.id);
          if (initCall) {
            this.initPending.delete(msg.id);
            if (msg.ok) initCall.resolve();
            else initCall.reject(new Error(msg.error || 'Whisper init failed'));
            return;
          }

          if (this.activeCall && this.activeCall.id === msg.id) {
            const done = this.activeCall;
            this.activeCall = null;
            if (msg.ok) done.resolve(msg.text ?? '');
            else done.reject(new Error(msg.error || 'Whisper worker failed'));
            this.pumpQueue();
          }
        }
      }
    );

    worker.on('error', (err) => {
      const errStatus: WhisperStatus = {
        state: 'error',
        modelId: this.status.modelId,
        progress: 0,
        message: `Whisper worker error: ${err.message}`,
        isCached: false,
      };
      this.status = errStatus;
      this.onStatusChange(errStatus);
      for (const call of this.initPending.values()) {
        call.reject(err);
      }
      this.initPending.clear();
      if (this.activeCall) {
        this.activeCall.reject(err);
        this.activeCall = null;
      }
      for (const task of this.queuedTasks) {
        task.reject(err);
      }
      this.queuedTasks = [];
      this.worker = null;
    });

    worker.on('exit', () => {
      this.worker = null;
      this.activeCall = null;
    });

    this.worker = worker;
    return worker;
  }

  public async initModel(modelId: WhisperModelId): Promise<WhisperStatus> {
    const id = this.nextId++;
    const worker = this.ensureWorker();
    await new Promise<void>((resolve, reject) => {
      this.initPending.set(id, { resolve, reject });
      worker.postMessage({
        id,
        type: 'init',
        modelId,
        cacheDir: this.cacheDir,
      });
    });
    return this.status;
  }

  public async transcribe(
    audio: Float32Array,
    modelId: WhisperModelId,
    language: string,
    priority: TranscriptionPriority = 'final',
    initialPrompt?: string
  ): Promise<string> {
    // Never pile up stale interim preview calls behind any active or queued job
    if (priority === 'interim' && (this.activeCall !== null || this.queuedTasks.length > 0)) {
      return '';
    }

    // Drop any queued interim tasks immediately when a real chunk or final job arrives
    if (priority !== 'interim' && this.queuedTasks.length > 0) {
      const dropped: QueuedTask[] = [];
      this.queuedTasks = this.queuedTasks.filter((t) => {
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
      const task: QueuedTask = {
        id,
        priority,
        modelId,
        language,
        initialPrompt,
        audio,
        resolve,
        reject,
      };

      // Final goes right behind any earlier chunks so multi-clause order stays intact
      this.queuedTasks.push(task);

      this.pumpQueue();
    });
  }

  public dispose(): void {
    if (this.worker) {
      this.worker.terminate().catch(() => undefined);
      this.worker = null;
    }
    this.initPending.clear();
    this.activeCall = null;
    this.queuedTasks = [];
  }
}
