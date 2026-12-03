import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { WhisperModelId, WhisperStatus } from '../shared/types';

interface PendingCall {
  resolve: (value: string) => void;
  reject: (reason?: unknown) => void;
}

export class WhisperManager {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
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
          const call = this.pending.get(msg.id);
          if (!call) return;
          this.pending.delete(msg.id);
          if (msg.ok) {
            call.resolve(msg.text ?? '');
          } else {
            call.reject(new Error(msg.error || 'Whisper worker failed'));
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
      for (const call of this.pending.values()) {
        call.reject(err);
      }
      this.pending.clear();
      this.worker = null;
    });

    worker.on('exit', () => {
      this.worker = null;
    });

    this.worker = worker;
    return worker;
  }

  public async initModel(modelId: WhisperModelId): Promise<WhisperStatus> {
    const id = this.nextId++;
    const worker = this.ensureWorker();
    await new Promise<string>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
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
    language: string
  ): Promise<string> {
    const id = this.nextId++;
    const worker = this.ensureWorker();
    return new Promise<string>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({
        id,
        type: 'transcribe',
        modelId,
        cacheDir: this.cacheDir,
        audio,
        language,
      });
    });
  }

  public dispose(): void {
    if (this.worker) {
      this.worker.terminate().catch(() => undefined);
      this.worker = null;
    }
    this.pending.clear();
  }
}
