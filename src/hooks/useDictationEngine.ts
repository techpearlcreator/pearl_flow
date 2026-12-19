import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveAppContext,
  WhisperModelId,
  WhisperStatus,
} from '../types/desktop';
import {
  AudioDeviceOption,
  CaptureMode,
  CustomHotkey,
  HotkeyOption,
  NoteSpeaker,
} from '../types/dictation';
import { playDictationStartCue, playDictationStopCue } from '../utils/soundCues';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const BAR_COUNT = 24;
const IDLE_BARS = Array.from({ length: BAR_COUNT }, () => 0.08);
const HOLD_THRESHOLD_MS = 260;
const DOUBLE_TAP_WINDOW_MS = 340;
const WHISPER_SAMPLE_RATE = 16000;
const PRE_ROLL_SAMPLES = Math.round(WHISPER_SAMPLE_RATE * 0.5);
const EXACT_INTERIM_POLL_MS = 650;
const TINY_INTERIM_POLL_MS = 450;
const MAX_INTERIM_SAMPLES = WHISPER_SAMPLE_RATE * 6;
const MIN_CLAUSE_SAMPLES = Math.round(WHISPER_SAMPLE_RATE * 2.4);
const MAX_CLAUSE_SAMPLES = Math.round(WHISPER_SAMPLE_RATE * 10);
const DIP_SEARCH_SAMPLES = Math.round(WHISPER_SAMPLE_RATE * 1.4);
// Allow brief ~600ms thinking breaths without splitting fast phrases out of context
const CLAUSE_PAUSE_MS = 820;
const CLAUSE_VAD_RMS = 0.0072;

export type DictationTriggerSource = 'hold' | 'double-tap' | 'toggle-key' | 'button';

interface UseDictationEngineOptions {
  language: string;
  selectedDeviceId: string;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  whisperModel: WhisperModelId;
  dualEngineLive?: boolean;
  bilingualNotes?: boolean;
  warmMicEnabled: boolean;
  soundCuesEnabled: boolean;
  noiseSuppressionMode: boolean;
  initialPrompt?: string;
  onLiveClause?: (
    clauseText: string,
    elapsedMs: number,
    speaker: NoteSpeaker,
    originalText?: string
  ) => void;
  onSessionComplete: (
    rawText: string,
    durationMs: number,
    meta: { triggerSource: DictationTriggerSource; activeApp: ActiveAppContext | null }
  ) => void;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function matchesHotkeyDown(
  e: KeyboardEvent,
  hotkeyMode: HotkeyOption,
  customHotkey: CustomHotkey
): boolean {
  if (hotkeyMode === 'right-alt') {
    return e.code === 'AltRight' && !e.shiftKey && !e.metaKey;
  }
  if (hotkeyMode === 'ctrl-shift-d') {
    return e.code === 'KeyD' && (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey;
  }
  if (hotkeyMode === 'f8') {
    return e.code === 'F8' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
  }
  if (hotkeyMode === 'ctrl-space') {
    return e.code === 'Space' && e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
  }
  if (hotkeyMode === 'space') {
    return e.code === 'Space' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
  }
  if (hotkeyMode === 'alt-space') {
    return e.code === 'Space' && e.altKey && !e.ctrlKey && !e.metaKey;
  }
  if (hotkeyMode === 'ctrl-shift-space') {
    return e.code === 'Space' && (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey;
  }
  return (
    e.code === customHotkey.code &&
    e.altKey === customHotkey.alt &&
    e.ctrlKey === customHotkey.ctrl &&
    e.shiftKey === customHotkey.shift &&
    e.metaKey === customHotkey.meta
  );
}

function getPrimaryKeyCode(hotkeyMode: HotkeyOption, customHotkey: CustomHotkey): string {
  if (hotkeyMode === 'right-alt') return 'AltRight';
  if (hotkeyMode === 'ctrl-shift-d') return 'KeyD';
  if (hotkeyMode === 'f8') return 'F8';
  if (hotkeyMode === 'custom') return customHotkey.code;
  return 'Space';
}

function joinWithSpace(existing: string, segment: string): string {
  const cleanSeg = segment.trim();
  if (!cleanSeg) return existing;
  if (!existing.trim()) return cleanSeg;
  return `${existing.trimEnd()} ${cleanSeg}`;
}

function buildContextualPrompt(basePrompt?: string, committedText = ''): string | undefined {
  const base = basePrompt?.trim() ?? '';
  const recentWords = committedText
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(-10)
    .join(' ');
  if (recentWords) {
    return [base, `Context: ${recentWords}`].filter(Boolean).join(' ');
  }
  return base || undefined;
}

/**
 * Anti-aliased decimation from device sample rate (e.g. 48kHz / 44.1kHz) to 16kHz
 * using boxcar window averaging so high-frequency consonants stay sharp.
 */
function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === WHISPER_SAMPLE_RATE) {
    return new Float32Array(input);
  }
  const ratio = inputRate / WHISPER_SAMPLE_RATE;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(outputLength);
  let offsetBuffer = 0;
  for (let i = 0; i < outputLength; i += 1) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((i + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let j = offsetBuffer; j < nextOffsetBuffer; j += 1) {
      accum += input[j];
      count += 1;
    }
    result[i] = count > 0 ? accum / count : input[Math.min(input.length - 1, offsetBuffer)];
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function concatFloat32(chunks: Float32Array[], maxTailSamples?: number): Float32Array {
  let total = 0;
  for (const chunk of chunks) {
    total += chunk.length;
  }
  if (total === 0) return new Float32Array(0);

  const merged = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  if (maxTailSamples && merged.length > maxTailSamples) {
    return merged.slice(merged.length - maxTailSamples);
  }
  return merged;
}

interface ClauseBuffer {
  chunks: Float32Array[];
  rms: number[];
  samples: number;
  hasSpeech: boolean;
  speechStartSample: number;
  startTs: number;
  lastSpeechTs: number;
}

function createClauseBuffer(): ClauseBuffer {
  return {
    chunks: [],
    rms: [],
    samples: 0,
    hasSpeech: false,
    speechStartSample: -1,
    startTs: 0,
    lastSpeechTs: 0,
  };
}

function computeFrameRms(frame: Float32Array): number {
  let sq = 0;
  for (let i = 0; i < frame.length; i += 1) {
    sq += frame[i] * frame[i];
  }
  return Math.sqrt(sq / Math.max(1, frame.length));
}

/**
 * Splits a continuous ClauseBuffer cleanly at the quietest energy dip in its trailing window
 * so fast continuous speech (e.g. podcasts) never chops mid-word.
 */
function drainClauseBuffer(
  buf: ClauseBuffer,
  splitAtDip: boolean
): { pcm: Float32Array; startTs: number } | null {
  if (buf.chunks.length === 0 || !buf.hasSpeech) return null;

  const clauseStartTs = buf.startTs;

  if (!splitAtDip || buf.chunks.length < 12) {
    const pcm = concatFloat32(buf.chunks);
    buf.chunks = [];
    buf.rms = [];
    buf.samples = 0;
    buf.hasSpeech = false;
    buf.speechStartSample = -1;
    buf.startTs = 0;
    return { pcm, startTs: clauseStartTs };
  }

  // Locate start index of trailing ~1.4s search window (while keeping >= 60% of buffer)
  let tailSamples = 0;
  let windowStart = buf.chunks.length - 1;
  while (windowStart > Math.floor(buf.chunks.length * 0.6) && tailSamples < DIP_SEARCH_SAMPLES) {
    tailSamples += buf.chunks[windowStart].length;
    windowStart -= 1;
  }

  let bestIdx = buf.chunks.length - 1;
  let minRms = Infinity;
  for (let i = windowStart; i < buf.chunks.length - 1; i += 1) {
    if (buf.rms[i] < minRms) {
      minRms = buf.rms[i];
      bestIdx = i;
    }
  }

  const headChunks = buf.chunks.slice(0, bestIdx + 1);
  const carryChunks = buf.chunks.slice(bestIdx + 1);
  const carryRms = buf.rms.slice(bestIdx + 1);

  let carrySamples = 0;
  let carrySpeech = false;
  for (let i = 0; i < carryChunks.length; i += 1) {
    carrySamples += carryChunks[i].length;
    if (carryRms[i] >= CLAUSE_VAD_RMS) carrySpeech = true;
  }

  buf.chunks = carryChunks;
  buf.rms = carryRms;
  buf.samples = carrySamples;
  buf.hasSpeech = carrySpeech;
  buf.speechStartSample = carrySpeech ? 0 : -1;
  buf.startTs = carryChunks.length > 0 ? Date.now() : 0;

  return { pcm: concatFloat32(headChunks), startTs: clauseStartTs };
}

export function useDictationEngine({
  language,
  selectedDeviceId,
  hotkeyMode,
  customHotkey,
  captureMode,
  whisperModel,
  dualEngineLive = false,
  bilingualNotes = false,
  warmMicEnabled,
  soundCuesEnabled,
  noiseSuppressionMode,
  initialPrompt,
  onLiveClause,
  onSessionComplete,
}: UseDictationEngineOptions) {
  const desktopApi =
    typeof window !== 'undefined' ? window.pearlflowDesktop : undefined;
  const isDesktop = Boolean(desktopApi?.isDesktop);

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isHandsFreeLocked, setIsHandsFreeLocked] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [sessionRawText, setSessionRawText] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(IDLE_BARS);
  const [error, setError] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([]);
  const [activeApp, setActiveApp] = useState<ActiveAppContext | null>(null);
  const [whisperStatus, setWhisperStatus] = useState<WhisperStatus>({
    state: 'uninitialized',
    modelId: whisperModel,
    progress: 0,
    message: 'Offline Whisper ready to initialize',
    isCached: false,
  });

  const isSupported = isDesktop || Boolean(getSpeechRecognitionConstructor());

  const isRecordingRef = useRef(false);
  const isHandsFreeLockedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const pipelineInitPromiseRef = useRef<Promise<boolean> | null>(null);

  const waveTimerRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const interimTimerRef = useRef<number | null>(null);
  const interimBusyRef = useRef(false);
  const startTimeRef = useRef<number>(0);

  // Desktop 16kHz dual-stream PCM buffers (You = mic, Other = system loopback) + pre-roll
  const micBufferRef = useRef<ClauseBuffer>(createClauseBuffer());
  const sysBufferRef = useRef<ClauseBuffer>(createClauseBuffer());
  const hasSystemAudioRef = useRef<boolean>(false);
  const sysSmoothRmsRef = useRef<number>(0);
  const activeSessionIdRef = useRef<number>(0);
  const chunkChainRef = useRef<Promise<void>>(Promise.resolve());
  const committedDesktopTextRef = useRef<string>('');
  const pendingClausePreviewsRef = useRef<Array<{ id: number; text: string }>>([]);
  const activeInterimTextRef = useRef<string>('');
  const nextClauseIdRef = useRef<number>(1);
  const interimEpochRef = useRef<number>(0);
  const systemStreamRef = useRef<MediaStream | null>(null);
  const systemSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const systemAnalyserRef = useRef<AnalyserNode | null>(null);
  const systemWorkletRef = useRef<AudioWorkletNode | null>(null);
  const systemProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const systemMuteGainRef = useRef<GainNode | null>(null);

  const preRollChunksRef = useRef<Float32Array[]>([]);
  const preRollSampleCountRef = useRef<number>(0);
  const activeAppRef = useRef<ActiveAppContext | null>(null);
  const whisperStatusRef = useRef<WhisperStatus>(whisperStatus);
  whisperStatusRef.current = whisperStatus;
  const whisperModelRef = useRef<WhisperModelId>(whisperModel);
  whisperModelRef.current = whisperModel;
  const dualEngineLiveRef = useRef<boolean>(dualEngineLive);
  dualEngineLiveRef.current = dualEngineLive;
  const bilingualNotesRef = useRef<boolean>(bilingualNotes);
  bilingualNotesRef.current = bilingualNotes;
  const isBilingualNoteSessionRef = useRef<boolean>(false);
  const languageRef = useRef<string>(language);
  languageRef.current = language;
  const warmMicEnabledRef = useRef(warmMicEnabled);
  warmMicEnabledRef.current = warmMicEnabled;
  const initialPromptRef = useRef(initialPrompt);
  initialPromptRef.current = initialPrompt;

  // Accumulated transcripts across continuous restarts (Web Speech API)
  const committedSessionRef = useRef<string>('');
  const currentRunFinalCountRef = useRef<number>(0);
  const currentRunTextRef = useRef<string>('');
  const latestInterimRef = useRef<string>('');

  // Smart dual-mode shortcut state
  const holdActiveRef = useRef(false);
  const pressDownTimeRef = useRef<number>(0);
  const lastTapUpTimeRef = useRef<number>(0);
  const singleTapStopTimerRef = useRef<number | null>(null);
  const triggerSourceRef = useRef<DictationTriggerSource>('button');

  const onSessionCompleteRef = useRef(onSessionComplete);
  onSessionCompleteRef.current = onSessionComplete;
  const onLiveClauseRef = useRef(onLiveClause);
  onLiveClauseRef.current = onLiveClause;

  useEffect(() => {
    if (!desktopApi) return;
    desktopApi
      .getWhisperStatus()
      .then((status) => {
        if (status) setWhisperStatus(status);
      })
      .catch(() => undefined);

    const unsub = desktopApi.onWhisperStatus((status) => {
      setWhisperStatus(status);
    });
    return unsub;
  }, [desktopApi]);

  const initWhisperModel = useCallback(
    async (modelId: WhisperModelId = whisperModel) => {
      if (!desktopApi) return;
      try {
        const status = await desktopApi.initWhisperModel(modelId);
        if (status) setWhisperStatus(status);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Could not initialize offline Whisper model: ${msg}`);
      }
    },
    [desktopApi, whisperModel]
  );

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${index + 1}`,
        }));
      setAudioDevices(inputs);
    } catch {
      // Ignore enumerate failure when permissions are not yet granted
    }
  }, []);

  useEffect(() => {
    refreshDevices();
    if (navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
      return () => {
        navigator.mediaDevices.removeEventListener('devicechange', refreshDevices);
      };
    }
  }, [refreshDevices]);

  const stopSessionTimers = useCallback(() => {
    if (waveTimerRef.current !== null) {
      window.clearInterval(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (interimTimerRef.current !== null) {
      window.clearInterval(interimTimerRef.current);
      interimTimerRef.current = null;
    }
    setWaveformBars(IDLE_BARS);
  }, []);

  const detachSystemAudio = useCallback(() => {
    hasSystemAudioRef.current = false;
    sysSmoothRmsRef.current = 0;
    if (systemWorkletRef.current) {
      systemWorkletRef.current.port.onmessage = null;
      try {
        systemWorkletRef.current.disconnect();
      } catch {
        // ignore
      }
      systemWorkletRef.current = null;
    }
    if (systemProcessorRef.current) {
      systemProcessorRef.current.onaudioprocess = null;
      try {
        systemProcessorRef.current.disconnect();
      } catch {
        // ignore
      }
      systemProcessorRef.current = null;
    }
    if (systemMuteGainRef.current) {
      try {
        systemMuteGainRef.current.disconnect();
      } catch {
        // ignore
      }
      systemMuteGainRef.current = null;
    }
    systemAnalyserRef.current = null;
    if (systemSourceRef.current) {
      try {
        systemSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      systemSourceRef.current = null;
    }
    if (systemStreamRef.current) {
      systemStreamRef.current.getTracks().forEach((track) => track.stop());
      systemStreamRef.current = null;
    }
  }, []);

  const syncDesktopLiveDisplay = useCallback(() => {
    const pendingJoined = pendingClausePreviewsRef.current
      .map((item) => item.text)
      .filter(Boolean)
      .join(' ');
    const combinedInterim = joinWithSpace(pendingJoined, activeInterimTextRef.current).trim();
    setSessionRawText(committedDesktopTextRef.current);
    setInterimText(combinedInterim);
  }, []);

  const queueTranscribedClause = useCallback(
    (clausePcm: Float32Array, clauseStartTs: number, speaker: NoteSpeaker, previewText = '') => {
      if (!desktopApi || clausePcm.length < WHISPER_SAMPLE_RATE * 0.25) return;

      const sessionId = activeSessionIdRef.current;
      const modelToUse = whisperModelRef.current;
      const langToUse = languageRef.current;
      const clauseElapsed = Math.max(0, (clauseStartTs || Date.now()) - startTimeRef.current);
      const clauseId = nextClauseIdRef.current++;

      if (previewText.trim()) {
        pendingClausePreviewsRef.current.push({ id: clauseId, text: previewText.trim() });
        syncDesktopLiveDisplay();
      }

      const nextInChain = chunkChainRef.current.then(async () => {
        if (activeSessionIdRef.current !== sessionId) return;
        try {
          const contextualPrompt = buildContextualPrompt(
            initialPromptRef.current,
            committedDesktopTextRef.current
          );

          const chunkText = await desktopApi.transcribeAudio(
            clausePcm,
            modelToUse,
            langToUse,
            'chunk',
            contextualPrompt
          );
          if (activeSessionIdRef.current !== sessionId) return;
          pendingClausePreviewsRef.current = pendingClausePreviewsRef.current.filter(
            (item) => item.id !== clauseId
          );
          const cleaned = chunkText.trim();
          if (cleaned) {
            let originalText: string | undefined;
            if (isBilingualNoteSessionRef.current && langToUse.toLowerCase().startsWith('ta')) {
              const rawOriginal = await desktopApi
                .transcribeAudio(clausePcm, modelToUse, langToUse, 'chunk', undefined, 'transcribe')
                .catch(() => '');
              if (activeSessionIdRef.current !== sessionId) return;
              const trimmedOrig = rawOriginal.trim();
              if (trimmedOrig) originalText = trimmedOrig;
            }
            committedDesktopTextRef.current = joinWithSpace(
              committedDesktopTextRef.current,
              cleaned
            );
            onLiveClauseRef.current?.(cleaned, clauseElapsed, speaker, originalText);
          }
          syncDesktopLiveDisplay();
        } catch {
          pendingClausePreviewsRef.current = pendingClausePreviewsRef.current.filter(
            (item) => item.id !== clauseId
          );
          syncDesktopLiveDisplay();
        }
      });

      chunkChainRef.current = nextInChain;
    },
    [desktopApi, syncDesktopLiveDisplay]
  );

  const flushChannelClause = useCallback(
    (speaker: NoteSpeaker, splitAtDip = false) => {
      if (!desktopApi || !isRecordingRef.current) return;
      const buf = speaker === 'you' ? micBufferRef.current : sysBufferRef.current;
      const drained = drainClauseBuffer(buf, splitAtDip);
      if (!drained) return;
      const capturedPreview = activeInterimTextRef.current;
      interimEpochRef.current += 1;
      activeInterimTextRef.current = '';
      queueTranscribedClause(drained.pcm, drained.startTs, speaker, capturedPreview);
    },
    [desktopApi, queueTranscribedClause]
  );

  const teardownAudioPipeline = useCallback(() => {
    stopSessionTimers();
    detachSystemAudio();
    if (workletRef.current) {
      workletRef.current.port.onmessage = null;
      try {
        workletRef.current.disconnect();
      } catch {
        // ignore
      }
      workletRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (gainRef.current) {
      try {
        gainRef.current.disconnect();
      } catch {
        // ignore
      }
      gainRef.current = null;
    }
    analyserRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    preRollChunksRef.current = [];
    preRollSampleCountRef.current = 0;
  }, [stopSessionTimers]);

  const pushSystemFrame = useCallback(
    (resampled: Float32Array) => {
      if (!isRecordingRef.current) return;
      const frameRms = computeFrameRms(resampled);
      sysSmoothRmsRef.current = sysSmoothRmsRef.current * 0.72 + frameRms * 0.28;

      const buf = sysBufferRef.current;
      buf.chunks.push(resampled);
      buf.rms.push(frameRms);
      buf.samples += resampled.length;

      const now = Date.now();
      if (frameRms >= CLAUSE_VAD_RMS) {
        if (!buf.hasSpeech) {
          buf.startTs = now;
          buf.speechStartSample = Math.max(0, buf.samples - resampled.length);
        }
        buf.hasSpeech = true;
        buf.lastSpeechTs = now;
      }

      if (
        desktopApi &&
        whisperStatusRef.current.state === 'ready' &&
        buf.hasSpeech &&
        buf.samples >= MIN_CLAUSE_SAMPLES
      ) {
        if (now - buf.lastSpeechTs >= CLAUSE_PAUSE_MS) {
          flushChannelClause('other', false);
        } else if (buf.samples >= MAX_CLAUSE_SAMPLES) {
          flushChannelClause('other', true);
        }
      }
    },
    [desktopApi, flushChannelClause]
  );

  const pushResampledFrame = useCallback(
    (resampled: Float32Array) => {
      if (isRecordingRef.current) {
        const frameRms = computeFrameRms(resampled);
        const buf = micBufferRef.current;
        const now = Date.now();

        // Guard against speaker bleed when Mic + System Audio captures on laptop speakers
        const isEchoBleed =
          hasSystemAudioRef.current &&
          sysSmoothRmsRef.current > 0.01 &&
          frameRms < Math.max(0.025, sysSmoothRmsRef.current * 0.72);

        if (!isEchoBleed) {
          buf.chunks.push(resampled);
          buf.rms.push(frameRms);
          buf.samples += resampled.length;
          if (frameRms >= CLAUSE_VAD_RMS) {
            if (!buf.hasSpeech) {
              buf.startTs = now;
              buf.speechStartSample = Math.max(0, buf.samples - resampled.length);
            }
            buf.hasSpeech = true;
            buf.lastSpeechTs = now;
          }
        }

        if (
          desktopApi &&
          whisperStatusRef.current.state === 'ready' &&
          buf.hasSpeech &&
          buf.samples >= MIN_CLAUSE_SAMPLES
        ) {
          if (now - buf.lastSpeechTs >= CLAUSE_PAUSE_MS) {
            flushChannelClause('you', false);
          } else if (buf.samples >= MAX_CLAUSE_SAMPLES) {
            flushChannelClause('you', true);
          }
        }
        return;
      }

      if (warmMicEnabledRef.current) {
        preRollChunksRef.current.push(resampled);
        preRollSampleCountRef.current += resampled.length;
        while (
          preRollSampleCountRef.current > PRE_ROLL_SAMPLES &&
          preRollChunksRef.current.length > 1
        ) {
          const dropped = preRollChunksRef.current.shift();
          if (dropped) {
            preRollSampleCountRef.current -= dropped.length;
          }
        }
      }
    },
    [desktopApi, flushChannelClause]
  );

  const ensureAudioPipeline = useCallback(async (): Promise<boolean> => {
    if (streamRef.current && audioCtxRef.current && analyserRef.current) {
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume().catch(() => undefined);
      }
      return true;
    }

    if (pipelineInitPromiseRef.current) {
      return pipelineInitPromiseRef.current;
    }

    const initPromise = (async (): Promise<boolean> => {
      if (!navigator.mediaDevices?.getUserMedia) return false;

      try {
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: noiseSuppressionMode,
          noiseSuppression: noiseSuppressionMode,
          autoGainControl: true,
          channelCount: 1,
          ...(selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        streamRef.current = stream;
        refreshDevices();

        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextCtor) return false;

        const ctx = new AudioContextCtor({ latencyHint: 'interactive' });
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => undefined);
        }

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        analyserRef.current = analyser;

        if (desktopApi) {
          const muteGain = ctx.createGain();
          muteGain.gain.value = 0;
          gainRef.current = muteGain;
          muteGain.connect(ctx.destination);

          let workletAttached = false;
          if (ctx.audioWorklet) {
            try {
              await ctx.audioWorklet.addModule('./pcm-worklet.js');
              const worklet = new AudioWorkletNode(ctx, 'pearlflow-pcm-processor');
              worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
                const rawFrame = event.data;
                if (!rawFrame || rawFrame.length === 0) return;
                pushResampledFrame(downsampleTo16k(rawFrame, ctx.sampleRate));
              };
              source.connect(worklet);
              worklet.connect(muteGain);
              workletRef.current = worklet;
              workletAttached = true;
            } catch {
              workletAttached = false;
            }
          }

          if (!workletAttached) {
            const processor = ctx.createScriptProcessor(4096, 1, 1);
            processor.onaudioprocess = (event: AudioProcessingEvent) => {
              const channel = event.inputBuffer.getChannelData(0);
              pushResampledFrame(downsampleTo16k(channel, ctx.sampleRate));
            };
            source.connect(processor);
            processor.connect(muteGain);
            processorRef.current = processor;
          }
        }

        return true;
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
          setError('Microphone permission denied. Allow microphone access in your OS/app settings.');
        }
        return false;
      } finally {
        pipelineInitPromiseRef.current = null;
      }
    })();

    pipelineInitPromiseRef.current = initPromise;
    return initPromise;
  }, [
    desktopApi,
    noiseSuppressionMode,
    pushResampledFrame,
    refreshDevices,
    selectedDeviceId,
  ]);

  // Keep mic warm on desktop for zero-delay capture and pre-roll buffer
  useEffect(() => {
    if (!isDesktop) return;
    if (!warmMicEnabled) {
      if (!isRecordingRef.current) {
        teardownAudioPipeline();
      }
      return;
    }

    // Re-open clean pipeline when device or noise-suppression settings change
    if (!isRecordingRef.current && streamRef.current) {
      teardownAudioPipeline();
    }
    ensureAudioPipeline().catch(() => undefined);
  }, [
    ensureAudioPipeline,
    isDesktop,
    noiseSuppressionMode,
    selectedDeviceId,
    teardownAudioPipeline,
    warmMicEnabled,
  ]);

  const startWaveformInterval = useCallback(() => {
    if (waveTimerRef.current !== null) {
      window.clearInterval(waveTimerRef.current);
    }
    const analyser = analyserRef.current;
    if (!analyser) return;

    const micData = new Uint8Array(analyser.frequencyBinCount);
    const sysData = new Uint8Array(analyser.frequencyBinCount);
    waveTimerRef.current = window.setInterval(() => {
      if (!isRecordingRef.current) return;
      analyser.getByteFrequencyData(micData);
      const sysAnalyser = systemAnalyserRef.current;
      if (sysAnalyser) {
        sysAnalyser.getByteFrequencyData(sysData);
      }

      const nextBars: number[] = [];
      const binStep = Math.max(1, Math.floor(micData.length / BAR_COUNT));
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const idx = Math.min(micData.length - 1, i * binStep);
        const rawBin = sysAnalyser ? Math.max(micData[idx], sysData[idx]) : micData[idx];
        const value = rawBin / 255;
        const centerWeight = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / BAR_COUNT;
        const level = Math.max(0.1, Math.min(1, value * (0.75 + centerWeight * 0.55)));
        nextBars.push(level);
      }
      setWaveformBars(nextBars);
    }, 45);
  }, []);

  const resetSessionBuffers = useCallback(() => {
    micBufferRef.current = createClauseBuffer();
    sysBufferRef.current = createClauseBuffer();
    sysSmoothRmsRef.current = 0;
    committedDesktopTextRef.current = '';
    pendingClausePreviewsRef.current = [];
    activeInterimTextRef.current = '';
    interimEpochRef.current += 1;
    chunkChainRef.current = Promise.resolve();
    committedSessionRef.current = '';
    currentRunFinalCountRef.current = 0;
    currentRunTextRef.current = '';
    latestInterimRef.current = '';
    setInterimText('');
    setSessionRawText('');
    setElapsedMs(0);
  }, []);

  const cancelRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    activeSessionIdRef.current += 1;
    isRecordingRef.current = false;
    isHandsFreeLockedRef.current = false;
    holdActiveRef.current = false;
    setIsRecording(false);
    setIsHandsFreeLocked(false);
    setIsProcessing(false);
    activeAppRef.current = null;
    setActiveApp(null);
    detachSystemAudio();

    if (singleTapStopTimerRef.current !== null) {
      window.clearTimeout(singleTapStopTimerRef.current);
      singleTapStopTimerRef.current = null;
    }

    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore
      }
    }

    if (isDesktop && warmMicEnabledRef.current) {
      stopSessionTimers();
    } else {
      teardownAudioPipeline();
    }
    resetSessionBuffers();
  }, [isDesktop, resetSessionBuffers, stopSessionTimers, teardownAudioPipeline]);

  const finalizeSession = useCallback(async () => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    isHandsFreeLockedRef.current = false;
    holdActiveRef.current = false;
    setIsRecording(false);
    setIsHandsFreeLocked(false);

    if (soundCuesEnabled) {
      playDictationStopCue();
    }

    if (singleTapStopTimerRef.current !== null) {
      window.clearTimeout(singleTapStopTimerRef.current);
      singleTapStopTimerRef.current = null;
    }

    const durationMs = startTimeRef.current ? Date.now() - startTimeRef.current : 0;
    const triggerSource = triggerSourceRef.current;
    const capturedContext = activeAppRef.current;

    if (desktopApi) {
      const sessionId = activeSessionIdRef.current;
      const hadDualSystem = hasSystemAudioRef.current;
      const tailMic = micBufferRef.current;
      const tailSys = sysBufferRef.current;
      micBufferRef.current = createClauseBuffer();
      sysBufferRef.current = createClauseBuffer();

      const pendingChunkChain = chunkChainRef.current;
      detachSystemAudio();

      if (warmMicEnabledRef.current) {
        stopSessionTimers();
      } else {
        teardownAudioPipeline();
      }

      const micPcm = tailMic.chunks.length > 0 ? concatFloat32(tailMic.chunks) : new Float32Array(0);
      const sysPcm =
        hadDualSystem && tailSys.chunks.length > 0 ? concatFloat32(tailSys.chunks) : new Float32Array(0);
      const hasMicTail = micPcm.length >= WHISPER_SAMPLE_RATE * 0.16 && (!hadDualSystem || tailMic.hasSpeech);
      const hasSysTail = sysPcm.length >= WHISPER_SAMPLE_RATE * 0.16 && tailSys.hasSpeech;

      setIsProcessing(true);
      let finalizingTailsDone = false;
      try {
        // Build remaining speaker tails right away so fast Tiny preview can surface them immediately
        const tails: Array<{ speaker: NoteSpeaker; pcm: Float32Array; ts: number }> = [];
        if (hasSysTail) tails.push({ speaker: 'other', pcm: sysPcm, ts: tailSys.startTs });
        if (hasMicTail) tails.push({ speaker: 'you', pcm: micPcm, ts: tailMic.startTs });
        tails.sort((a, b) => a.ts - b.ts);

        if (
          dualEngineLiveRef.current &&
          tails.length > 0 &&
          !activeInterimTextRef.current.trim() &&
          whisperStatusRef.current.state === 'ready'
        ) {
          const previewPcm = tails[tails.length - 1].pcm;
          if (previewPcm.length >= WHISPER_SAMPLE_RATE * 0.25) {
            desktopApi
              .transcribeAudio(previewPcm, whisperModel, language, 'interim', initialPromptRef.current)
              .then((fastText) => {
                if (activeSessionIdRef.current !== sessionId || finalizingTailsDone) return;
                const trimmedFast = fastText.trim();
                if (trimmedFast && !activeInterimTextRef.current.trim()) {
                  activeInterimTextRef.current = trimmedFast;
                  syncDesktopLiveDisplay();
                }
              })
              .catch(() => undefined);
          }
        }

        await pendingChunkChain;
        if (activeSessionIdRef.current !== sessionId) return;

        for (let idx = 0; idx < tails.length; idx += 1) {
          const tail = tails[idx];
          const contextualPrompt = buildContextualPrompt(
            initialPromptRef.current,
            committedDesktopTextRef.current
          );
          const tailText = await desktopApi.transcribeAudio(
            tail.pcm,
            whisperModel,
            language,
            'final',
            contextualPrompt
          );
          if (activeSessionIdRef.current !== sessionId) return;
          const cleaned = tailText.trim();
          if (cleaned) {
            let originalText: string | undefined;
            if (isBilingualNoteSessionRef.current && language.toLowerCase().startsWith('ta')) {
              const rawOriginal = await desktopApi
                .transcribeAudio(tail.pcm, whisperModel, language, 'final', undefined, 'transcribe')
                .catch(() => '');
              if (activeSessionIdRef.current !== sessionId) return;
              const trimmedOrig = rawOriginal.trim();
              if (trimmedOrig) originalText = trimmedOrig;
            }
            committedDesktopTextRef.current = joinWithSpace(
              committedDesktopTextRef.current,
              cleaned
            );
            onLiveClauseRef.current?.(
              cleaned,
              Math.max(0, (tail.ts || Date.now()) - startTimeRef.current),
              tail.speaker,
              originalText
            );
          }
          if (idx === tails.length - 1) {
            activeInterimTextRef.current = '';
          }
          syncDesktopLiveDisplay();
        }

        finalizingTailsDone = true;
        activeInterimTextRef.current = '';
        pendingClausePreviewsRef.current = [];
        const mergedTranscript = committedDesktopTextRef.current.trim();

        if (mergedTranscript.length > 0) {
          onSessionCompleteRef.current(mergedTranscript, durationMs, {
            triggerSource,
            activeApp: capturedContext,
          });
        }
        resetSessionBuffers();
      } catch (err) {
        finalizingTailsDone = true;
        resetSessionBuffers();
        const msg = err instanceof Error ? err.message : String(err);
        setError(`Offline Whisper transcription error: ${msg}`);
      } finally {
        setIsProcessing(false);
        activeAppRef.current = null;
        setActiveApp(null);
      }
      return;
    }

    // Browser Web Speech API finalization
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // Ignore already stopped recognition
      }
    }

    teardownAudioPipeline();

    const base = [committedSessionRef.current, currentRunTextRef.current]
      .filter((part) => part.trim().length > 0)
      .join(' ')
      .trim();

    const combinedRaw = [base, latestInterimRef.current]
      .filter((part) => part.trim().length > 0)
      .join(' ')
      .trim();

    resetSessionBuffers();

    if (combinedRaw.length > 0) {
      onSessionCompleteRef.current(combinedRaw, durationMs, {
        triggerSource,
        activeApp: null,
      });
    }
  }, [
    desktopApi,
    detachSystemAudio,
    language,
    resetSessionBuffers,
    soundCuesEnabled,
    stopSessionTimers,
    syncDesktopLiveDisplay,
    teardownAudioPipeline,
    whisperModel,
  ]);

  const attachSystemAudio = useCallback(async () => {
    const ctx = audioCtxRef.current;
    if (!ctx || !navigator.mediaDevices?.getDisplayMedia) return false;

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      // Drop video tracks immediately — Note Taker only listens to system/meeting audio
      displayStream.getVideoTracks().forEach((t) => t.stop());
      if (displayStream.getAudioTracks().length === 0) {
        displayStream.getTracks().forEach((t) => t.stop());
        return false;
      }

      const sysSource = ctx.createMediaStreamSource(displayStream);
      const sysAnalyser = ctx.createAnalyser();
      sysAnalyser.fftSize = 128;
      sysAnalyser.smoothingTimeConstant = 0.72;
      sysSource.connect(sysAnalyser);

      const sysMuteGain = ctx.createGain();
      sysMuteGain.gain.value = 0;
      sysMuteGain.connect(ctx.destination);

      let workletAttached = false;
      if (ctx.audioWorklet) {
        try {
          await ctx.audioWorklet.addModule('./pcm-worklet.js');
          const sysWorklet = new AudioWorkletNode(ctx, 'pearlflow-pcm-processor');
          sysWorklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
            const rawFrame = event.data;
            if (!rawFrame || rawFrame.length === 0) return;
            pushSystemFrame(downsampleTo16k(rawFrame, ctx.sampleRate));
          };
          sysSource.connect(sysWorklet);
          sysWorklet.connect(sysMuteGain);
          systemWorkletRef.current = sysWorklet;
          workletAttached = true;
        } catch {
          workletAttached = false;
        }
      }

      if (!workletAttached) {
        const sysProc = ctx.createScriptProcessor(4096, 1, 1);
        sysProc.onaudioprocess = (event: AudioProcessingEvent) => {
          const channel = event.inputBuffer.getChannelData(0);
          pushSystemFrame(downsampleTo16k(channel, ctx.sampleRate));
        };
        sysSource.connect(sysProc);
        sysProc.connect(sysMuteGain);
        systemProcessorRef.current = sysProc;
      }

      systemStreamRef.current = displayStream;
      systemSourceRef.current = sysSource;
      systemAnalyserRef.current = sysAnalyser;
      systemMuteGainRef.current = sysMuteGain;
      hasSystemAudioRef.current = true;
      return true;
    } catch {
      return false;
    }
  }, [pushSystemFrame]);

  const startRecording = useCallback(
    async (locked = false, options?: { captureSystemAudio?: boolean; isNoteSession?: boolean }) => {
      if (isRecordingRef.current) return;

      isBilingualNoteSessionRef.current = Boolean(
        options?.isNoteSession && bilingualNotesRef.current
      );

      if (!desktopApi) {
        const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
        if (!SpeechRecognitionCtor) {
          setError(
            'Speech recognition is not supported in this browser. Try Chrome, Edge, or Safari for live voice capture.'
          );
          return;
        }
      }

      activeSessionIdRef.current += 1;
      setError(null);
      resetSessionBuffers();

      // Prepend warm 450ms pre-roll audio for dictation (skip for Note Capture to avoid pre-click room sound)
      if (desktopApi && !options?.captureSystemAudio && preRollChunksRef.current.length > 0) {
        for (const chunk of preRollChunksRef.current) {
          micBufferRef.current.chunks.push(chunk);
          micBufferRef.current.rms.push(computeFrameRms(chunk));
          micBufferRef.current.samples += chunk.length;
        }
        preRollChunksRef.current = [];
        preRollSampleCountRef.current = 0;
      }

      isRecordingRef.current = true;
      isHandsFreeLockedRef.current = locked;
      setIsRecording(true);
      setIsHandsFreeLocked(locked);
      startTimeRef.current = Date.now();
      micBufferRef.current.lastSpeechTs = startTimeRef.current;
      sysBufferRef.current.lastSpeechTs = startTimeRef.current;

      if (soundCuesEnabled) {
        playDictationStartCue();
      }

      timerRef.current = window.setInterval(() => {
        if (startTimeRef.current) {
          setElapsedMs(Date.now() - startTimeRef.current);
        }
      }, 100);

      const ready = await ensureAudioPipeline();
      if (!isRecordingRef.current) return;
      if (ready) {
        startWaveformInterval();
        if (options?.captureSystemAudio) {
          await attachSystemAudio();
        }
      }

      if (desktopApi) {
        if (whisperStatusRef.current.state === 'uninitialized') {
          desktopApi.initWhisperModel(whisperModel).catch(() => undefined);
        }

        // Periodic live preview of whichever speaker stream is currently active
        const pollIntervalMs = dualEngineLiveRef.current
          ? TINY_INTERIM_POLL_MS
          : EXACT_INTERIM_POLL_MS;
        interimTimerRef.current = window.setInterval(async () => {
          if (!isRecordingRef.current || interimBusyRef.current) return;
          if (whisperStatusRef.current.state !== 'ready') return;

          const activeBuf =
            hasSystemAudioRef.current && sysBufferRef.current.lastSpeechTs >= micBufferRef.current.lastSpeechTs
              ? sysBufferRef.current
              : micBufferRef.current;
          if (!activeBuf.hasSpeech) return;
          const speechSpanSamples =
            activeBuf.speechStartSample >= 0 ? activeBuf.samples - activeBuf.speechStartSample : 0;
          const minSpeechSamples = dualEngineLiveRef.current
            ? Math.round(WHISPER_SAMPLE_RATE * 0.4)
            : Math.round(WHISPER_SAMPLE_RATE * 0.85);
          if (speechSpanSamples < minSpeechSamples) return;

          const snapshot = concatFloat32(activeBuf.chunks, MAX_INTERIM_SAMPLES);
          if (snapshot.length < minSpeechSamples) return;

          const callEpoch = interimEpochRef.current;
          const sessionId = activeSessionIdRef.current;
          interimBusyRef.current = true;
          try {
            const partial = await desktopApi.transcribeAudio(
              snapshot,
              whisperModel,
              language,
              'interim',
              initialPromptRef.current
            );
            if (
              !isRecordingRef.current ||
              activeSessionIdRef.current !== sessionId ||
              interimEpochRef.current !== callEpoch
            ) {
              return;
            }
            const trimmedPartial = partial.trim();
            if (trimmedPartial) {
              activeInterimTextRef.current = trimmedPartial;
              syncDesktopLiveDisplay();
            }
          } catch {
            // Ignore transient interim errors
          } finally {
            interimBusyRef.current = false;
          }
        }, pollIntervalMs);

        return;
      }

      // Start Web Speech API Recognizer (browser fallback)
      const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
      if (!SpeechRecognitionCtor) return;

      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = language;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let newlyFinalizedText = '';
          let finalCountThisEvent = 0;
          let interimJoined = '';

          for (let i = 0; i < event.results.length; i += 1) {
            const result = event.results[i];
            const transcript = result[0]?.transcript ?? '';
            if (result.isFinal) {
              if (i >= currentRunFinalCountRef.current) {
                newlyFinalizedText += `${transcript} `;
              }
              finalCountThisEvent = i + 1;
            } else {
              interimJoined += transcript;
            }
          }

          if (finalCountThisEvent > currentRunFinalCountRef.current) {
            currentRunTextRef.current = joinWithSpace(
              currentRunTextRef.current,
              newlyFinalizedText
            );
            currentRunFinalCountRef.current = finalCountThisEvent;
          }

          latestInterimRef.current = interimJoined.trim();

          const fullCommitted = [committedSessionRef.current, currentRunTextRef.current]
            .filter((part) => part.trim().length > 0)
            .join(' ')
            .trim();

          setSessionRawText(fullCommitted);
          setInterimText(latestInterimRef.current);
        };

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          if (event.error === 'aborted') return;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setError('Microphone access was blocked. Check your browser site permissions.');
            finalizeSession();
            return;
          }
          if (event.error === 'audio-capture') {
            setError('No active microphone detected. Connect a microphone and try again.');
            finalizeSession();
            return;
          }
          if (event.error === 'network') {
            setError(
              'Browser speech service could not reach its recognition backend. Check your connection or OS offline speech pack.'
            );
            finalizeSession();
            return;
          }
          if (event.error === 'no-speech') {
            return;
          }
          setError(`Speech recognition error: ${event.error}`);
        };

        recognition.onend = () => {
          if (currentRunTextRef.current.trim()) {
            committedSessionRef.current = joinWithSpace(
              committedSessionRef.current,
              currentRunTextRef.current
            );
            currentRunTextRef.current = '';
            currentRunFinalCountRef.current = 0;
          }

          if (isRecordingRef.current) {
            try {
              recognition.start();
            } catch {
              finalizeSession();
            }
          }
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        setError('Unable to start browser speech recognition.');
        finalizeSession();
      }
    },
    [
      attachSystemAudio,
      desktopApi,
      ensureAudioPipeline,
      finalizeSession,
      language,
      resetSessionBuffers,
      soundCuesEnabled,
      startWaveformInterval,
      syncDesktopLiveDisplay,
      whisperModel,
    ]
  );

  const stopRecording = useCallback(() => {
    finalizeSession();
  }, [finalizeSession]);

  const toggleRecording = useCallback(async () => {
    if (isRecordingRef.current) {
      stopRecording();
    } else {
      triggerSourceRef.current = 'button';
      if (desktopApi) {
        const ctx = await desktopApi.getActiveAppContext().catch(() => null);
        activeAppRef.current = ctx;
        setActiveApp(ctx);
      }
      startRecording(true);
    }
  }, [desktopApi, startRecording, stopRecording]);

  // Desktop global OS keyboard hook commands from Electron Main Process
  useEffect(() => {
    if (!desktopApi) return;

    const unsub = desktopApi.onGlobalDictationCommand((cmd) => {
      if (cmd.activeApp) {
        activeAppRef.current = cmd.activeApp;
        setActiveApp(cmd.activeApp);
      }

      if (cmd.type === 'start') {
        triggerSourceRef.current = cmd.triggerSource;
        startRecording(cmd.triggerSource === 'double-tap');
        return;
      }

      if (cmd.type === 'lock-hands-free') {
        isHandsFreeLockedRef.current = true;
        triggerSourceRef.current = 'double-tap';
        setIsHandsFreeLocked(true);
        return;
      }

      if (cmd.type === 'stop') {
        finalizeSession();
        return;
      }

      if (cmd.type === 'cancel') {
        cancelRecording();
        return;
      }

      if (cmd.type === 'toggle') {
        if (isRecordingRef.current) {
          finalizeSession();
        } else {
          triggerSourceRef.current = cmd.triggerSource;
          startRecording(true);
        }
      }
    });

    return unsub;
  }, [cancelRecording, desktopApi, finalizeSession, startRecording]);

  // Browser-only keyboard listener (and bare Space inside Pearlflow Studio)
  useEffect(() => {
    if (isDesktop && hotkeyMode !== 'space') {
      return;
    }

    const primaryCode = getPrimaryKeyCode(hotkeyMode, customHotkey);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isRecordingRef.current) {
        e.preventDefault();
        cancelRecording();
        return;
      }

      if (e.repeat) return;
      if (!matchesHotkeyDown(e, hotkeyMode, customHotkey)) return;
      if (hotkeyMode === 'space' && isEditableElement(e.target)) return;

      e.preventDefault();

      if (captureMode === 'toggle') {
        if (isRecordingRef.current) {
          stopRecording();
        } else {
          triggerSourceRef.current = 'toggle-key';
          startRecording(true);
        }
        return;
      }

      if (captureMode === 'hold') {
        if (!holdActiveRef.current) {
          holdActiveRef.current = true;
          triggerSourceRef.current = 'hold';
          startRecording(false);
        }
        return;
      }

      if (isHandsFreeLockedRef.current) {
        stopRecording();
        return;
      }

      const now = Date.now();
      const sinceLastTap = now - lastTapUpTimeRef.current;

      if (singleTapStopTimerRef.current !== null) {
        window.clearTimeout(singleTapStopTimerRef.current);
        singleTapStopTimerRef.current = null;
      }

      if (sinceLastTap <= DOUBLE_TAP_WINDOW_MS) {
        holdActiveRef.current = false;
        isHandsFreeLockedRef.current = true;
        triggerSourceRef.current = 'double-tap';
        setIsHandsFreeLocked(true);
        if (!isRecordingRef.current) {
          startRecording(true);
        }
        return;
      }

      pressDownTimeRef.current = now;
      holdActiveRef.current = true;
      triggerSourceRef.current = 'hold';
      if (!isRecordingRef.current) {
        startRecording(false);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== primaryCode) return;

      if (captureMode === 'hold' && holdActiveRef.current) {
        e.preventDefault();
        holdActiveRef.current = false;
        stopRecording();
        return;
      }

      if (captureMode === 'smart' && holdActiveRef.current && !isHandsFreeLockedRef.current) {
        e.preventDefault();
        holdActiveRef.current = false;
        const heldMs = Date.now() - pressDownTimeRef.current;

        if (heldMs >= HOLD_THRESHOLD_MS) {
          stopRecording();
        } else {
          lastTapUpTimeRef.current = Date.now();
          singleTapStopTimerRef.current = window.setTimeout(() => {
            singleTapStopTimerRef.current = null;
            if (!isHandsFreeLockedRef.current && isRecordingRef.current) {
              stopRecording();
            }
          }, DOUBLE_TAP_WINDOW_MS);
        }
      }
    };

    const handleWindowBlur = () => {
      if (
        (captureMode === 'hold' || captureMode === 'smart') &&
        holdActiveRef.current &&
        !isHandsFreeLockedRef.current
      ) {
        holdActiveRef.current = false;
        stopRecording();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    cancelRecording,
    captureMode,
    customHotkey,
    hotkeyMode,
    isDesktop,
    startRecording,
    stopRecording,
    toggleRecording,
  ]);

  useEffect(() => {
    return () => {
      if (singleTapStopTimerRef.current !== null) {
        window.clearTimeout(singleTapStopTimerRef.current);
      }
      if (recognitionRef.current) {
        recognitionRef.current.onend = null;
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      teardownAudioPipeline();
    };
  }, [teardownAudioPipeline]);

  return {
    isDesktop,
    isSupported,
    isRecording,
    isProcessing,
    isHandsFreeLocked,
    interimText,
    sessionRawText,
    elapsedMs,
    waveformBars,
    error,
    audioDevices,
    activeApp,
    whisperStatus,
    initWhisperModel,
    startRecording: () => startRecording(true),
    startNoteCapture: (captureSystemAudio = false) =>
      startRecording(true, { captureSystemAudio, isNoteSession: true }),
    stopRecording,
    cancelRecording,
    toggleRecording,
    refreshDevices,
    clearError: () => setError(null),
  };
}
