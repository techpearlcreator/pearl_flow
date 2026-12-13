import os from 'node:os';
import { parentPort, workerData } from 'node:worker_threads';
import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers';
import { preprocessAudioForSpeech, WHISPER_SAMPLE_RATE } from './audioPreprocess';
import type { TranscriptionPriority, WhisperModelId, WhisperStatus, WhisperTask } from '../shared/types';

interface WorkerInitData {
  role?: 'primary' | 'live';
  maxThreads?: number;
  quiet?: boolean;
}

const initData = (workerData ?? {}) as WorkerInitData;
const IS_QUIET_WORKER = Boolean(initData.quiet);
const IS_LIVE_LANE = initData.role === 'live';

interface WorkerRequest {
  id: number;
  type: 'init' | 'transcribe';
  modelId: WhisperModelId;
  cacheDir: string;
  audio?: Float32Array;
  language?: string;
  priority?: TranscriptionPriority;
  task?: WhisperTask;
  initialPrompt?: string;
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
  ta: 'tamil',
};

const DEFAULT_CPU_THREADS = Math.min(8, Math.max(2, Math.floor(os.cpus().length * 0.75)));
const CPU_THREADS = Math.max(
  1,
  Math.min(initData.maxThreads ?? DEFAULT_CPU_THREADS, os.cpus().length || 2)
);

let activePipeline: AutomaticSpeechRecognitionPipeline | null = null;
let loadedModelId: WhisperModelId | null = null;
let loadingPromise: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function postStatus(status: WhisperStatus): void {
  if (IS_QUIET_WORKER) return;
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

async function transcribeWithOptionalPrompt(
  pipe: AutomaticSpeechRecognitionPipeline,
  processed: Float32Array,
  genOptions: Record<string, unknown>,
  initialPrompt?: string
): Promise<string> {
  const promptText = initialPrompt?.trim();
  const pipeAny = pipe as unknown as {
    tokenizer?: {
      convert_tokens_to_ids?: (tok: string) => number | undefined;
      encode?: (text: string, opts?: { add_special_tokens?: boolean }) => number[];
      decode?: (ids: Array<number | bigint>, opts?: { skip_special_tokens?: boolean }) => string;
      unk_token_id?: number;
    };
    processor?: (audio: Float32Array) => Promise<{ input_features: unknown }>;
    model?: {
      config?: { model_type?: string };
      _prepare_generation_config?: (cfg: null, opts: Record<string, unknown>) => Record<string, unknown>;
      _retrieve_init_tokens?: (cfg: Record<string, unknown>) => number[];
      generate?: (opts: Record<string, unknown>) => Promise<Array<{ tolist: () => Array<number | bigint> }>>;
    };
  };

  // Inject initial_prompt tokens via Whisper <|startofprev|> when supported on single-window clips
  if (
    promptText &&
    !genOptions.chunk_length_s &&
    pipeAny.model?.config?.model_type === 'whisper' &&
    pipeAny.tokenizer?.convert_tokens_to_ids &&
    pipeAny.tokenizer.encode &&
    pipeAny.tokenizer.decode &&
    pipeAny.processor &&
    pipeAny.model._prepare_generation_config &&
    pipeAny.model._retrieve_init_tokens &&
    pipeAny.model.generate
  ) {
    try {
      const prevId = pipeAny.tokenizer.convert_tokens_to_ids('<|startofprev|>');
      if (
        typeof prevId === 'number' &&
        prevId >= 0 &&
        prevId !== pipeAny.tokenizer.unk_token_id
      ) {
        const promptIds = pipeAny.tokenizer.encode(promptText, { add_special_tokens: false });
        if (Array.isArray(promptIds) && promptIds.length > 0) {
          const genCfg = pipeAny.model._prepare_generation_config(null, genOptions);
          const baseInit = pipeAny.model._retrieve_init_tokens(genCfg);
          const decoderInitIds = [prevId, ...promptIds.slice(0, 80), ...baseInit];
          const feature = await pipeAny.processor(processed);
          const generated = await pipeAny.model.generate({
            inputs: feature.input_features,
            ...genOptions,
            decoder_input_ids: decoderInitIds,
          });
          const rawTokens = generated?.[0]?.tolist?.() ?? [];
          const newTokens = rawTokens.slice(decoderInitIds.length);
          return pipeAny.tokenizer.decode(newTokens, { skip_special_tokens: true });
        }
      }
    } catch {
      // Fall back cleanly to standard pipeline invocation below
    }
  }

  const output = await pipe(processed, genOptions);
  return Array.isArray(output) ? output.map((item) => item.text).join(' ') : output.text;
}

parentPort?.on('message', async (req: WorkerRequest) => {
  try {
    if (req.type === 'init') {
      await ensureModel(req.modelId, req.cacheDir);
      parentPort?.postMessage({ id: req.id, ok: true });
      return;
    }

    if (req.type === 'transcribe') {
      const isInterim = req.priority === 'interim';
      const processed = req.audio
        ? preprocessAudioForSpeech(req.audio, {
            trimSilence: true,
            fastPadding: isInterim && IS_LIVE_LANE,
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
      const whisperTask: WhisperTask =
        req.task ?? (langCode === 'ta' ? 'translate' : 'transcribe');
      const needsChunking = processed.length > WHISPER_SAMPLE_RATE * 28;

      const genOptions: Record<string, unknown> = {
        ...(isEnglishOnly ? {} : { language: whisperLang, task: whisperTask }),
        num_beams: isInterim ? 1 : 2,
        no_repeat_ngram_size: 3,
        ...(isInterim ? { max_new_tokens: 96 } : {}),
        ...(needsChunking ? { chunk_length_s: 24, stride_length_s: 4 } : {}),
      };

      const rawText = await transcribeWithOptionalPrompt(
        pipe,
        processed,
        genOptions,
        req.initialPrompt
      );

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
