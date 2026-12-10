import os from 'node:os';
import { parentPort } from 'node:worker_threads';
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import { preprocessAudioForSpeech, WHISPER_SAMPLE_RATE } from './audioPreprocess';
import type { TranscriptionPriority, WhisperModelId, WhisperStatus } from '../shared/types';

interface WorkerRequest {
  id: number;
  type: 'init' | 'transcribe';
  modelId: WhisperModelId;
  cacheDir: string;
  audio?: Float32Array;
  language?: string;
  priority?: TranscriptionPriority;
}

interface ProgressPayload {
  status?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

const WHISPER_LANG_MAP: Record<string, string> = {
  en: 'english',
  es: 'spanish',
  fr: 'french',
  de: 'german',
  pt: 'portuguese',
  ja: 'japanese',
  hi: 'hindi',
  zh: 'chinese',
};

const CPU_THREADS = Math.min(8, Math.max(2, Math.floor(os.cpus().length * 0.75)));

let activePipeline: AutomaticSpeechRecognitionPipeline | null = null;
let loadedModelId: WhisperModelId | null = null;
let loadingPromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function postStatus(status: WhisperStatus): void {
  parentPort?.postMessage({ type: 'status', status });
}

function cleanWhisperTranscript(raw: string): string {
  return raw
    .replace(/\[(?:BLANK_AUDIO|SILENCE|MUSIC|APPLAUSE|LAUGHTER)\]/gi, '')
    .replace(/\((?:silence|music|sighs|laughs|inaudible|background noise)\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

async function createQuantizedOrFallbackPipeline(
  modelId: WhisperModelId,
  onProgress: (info: ProgressPayload) => void
): Promise<AutomaticSpeechRecognitionPipeline> {
  const sessionOptions = {
    intraOpNumThreads: CPU_THREADS,
    interOpNumThreads: 1,
    graphOptimizationLevel: 'all' as const,
  };

  try {
    return (await pipeline('automatic-speech-recognition', modelId, {
      dtype: {
        encoder_model: 'q8',
        decoder_model_merged: 'q8',
      },
      session_options: sessionOptions,
      progress_callback: onProgress,
    })) as AutomaticSpeechRecognitionPipeline;
  } catch {
    // Fallback if a specific cached variant only has fp32 encoder
    return (await pipeline('automatic-speech-recognition', modelId, {
      dtype: {
        encoder_model: 'fp32',
        decoder_model_merged: 'q8',
      },
      session_options: sessionOptions,
      progress_callback: onProgress,
    })) as AutomaticSpeechRecognitionPipeline;
  }
}

async function ensureModel(
  modelId: WhisperModelId,
  cacheDir: string
): Promise<AutomaticSpeechRecognitionPipeline> {
  if (activePipeline && loadedModelId === modelId) {
    return activePipeline;
  }

  if (loadingPromise && loadedModelId === modelId) {
    return loadingPromise;
  }

  env.cacheDir = cacheDir;
  env.allowLocalModels = true;
  env.allowRemoteModels = true;

  loadedModelId = modelId;
  activePipeline = null;

  const fileProgress = new Map<string, { loaded: number; total: number }>();

  postStatus({
    state: 'downloading',
    modelId,
    progress: 0,
    message: `Preparing fast q8 Whisper model (${modelId.split('/').pop()})...`,
    isCached: false,
  });

  const handleProgress = (info: ProgressPayload) => {
    if (
      info.file &&
      typeof info.loaded === 'number' &&
      typeof info.total === 'number' &&
      info.total > 0
    ) {
      fileProgress.set(info.file, { loaded: info.loaded, total: info.total });
      let totalLoaded = 0;
      let totalBytes = 0;
      for (const entry of fileProgress.values()) {
        totalLoaded += entry.loaded;
        totalBytes += entry.total;
      }
      const pct = totalBytes > 0 ? Math.min(99, Math.round((totalLoaded / totalBytes) * 100)) : 0;
      postStatus({
        state: 'downloading',
        modelId,
        progress: pct,
        message: `Downloading offline Whisper (${pct}%)...`,
        isCached: false,
      });
    } else if (info.status === 'ready') {
      postStatus({
        state: 'loading',
        modelId,
        progress: 99,
        message: 'Warming q8 ONNX speech engine...',
        isCached: true,
      });
    }
  };

  loadingPromise = createQuantizedOrFallbackPipeline(modelId, handleProgress);

  try {
    const pipe = await loadingPromise;
    activePipeline = pipe;
    postStatus({
      state: 'ready',
      modelId,
      progress: 100,
      message: 'Offline Whisper ready (q8 fast CPU)',
      isCached: true,
    });
    return pipe;
  } catch (err) {
    loadedModelId = null;
    activePipeline = null;
    const message = err instanceof Error ? err.message : String(err);
    postStatus({
      state: 'error',
      modelId,
      progress: 0,
      message: `Whisper load failed: ${message}`,
      isCached: false,
    });
    throw err;
  } finally {
    loadingPromise = null;
  }
}

parentPort?.on('message', async (req: WorkerRequest) => {
  try {
    if (req.type === 'init') {
      await ensureModel(req.modelId, req.cacheDir);
      parentPort?.postMessage({ id: req.id, ok: true });
      return;
    }

    if (req.type === 'transcribe') {
      const processed = req.audio
        ? preprocessAudioForSpeech(req.audio, {
            trimSilence: req.priority !== 'interim',
          })
        : null;
      if (!processed) {
        parentPort?.postMessage({ id: req.id, ok: true, text: '' });
        return;
      }

      const pipe = await ensureModel(req.modelId, req.cacheDir);
      const isEnglishOnly = req.modelId.endsWith('.en');
      const langCode = (req.language || 'en-US').split('-')[0].toLowerCase();
      const whisperLang = WHISPER_LANG_MAP[langCode] ?? langCode;
      const needsChunking = processed.length > WHISPER_SAMPLE_RATE * 28;

      const output = await pipe(processed, {
        ...(isEnglishOnly ? {} : { language: whisperLang, task: 'transcribe' }),
        num_beams: req.priority === 'interim' ? 1 : req.priority === 'final' ? 3 : 2,
        no_repeat_ngram_size: 3,
        ...(needsChunking ? { chunk_length_s: 24, stride_length_s: 4 } : {}),
      });

      const rawText = Array.isArray(output)
        ? output.map((item) => item.text).join(' ')
        : output.text;

      parentPort?.postMessage({
        id: req.id,
        ok: true,
        text: cleanWhisperTranscript(rawText || ''),
      });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    parentPort?.postMessage({ id: req.id, ok: false, error: message });
  }
});
