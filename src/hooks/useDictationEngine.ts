import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioDeviceOption,
  CaptureMode,
  CustomHotkey,
  HotkeyOption,
} from '../types/dictation';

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

export type DictationTriggerSource = 'hold' | 'double-tap' | 'toggle-key' | 'button';

interface UseDictationEngineOptions {
  language: string;
  selectedDeviceId: string;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  onSessionComplete: (
    rawText: string,
    durationMs: number,
    meta: { triggerSource: DictationTriggerSource }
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
  if (hotkeyMode === 'ctrl-space') {
    return e.code === 'Space' && e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
  }
  if (hotkeyMode === 'right-alt') {
    return e.code === 'AltRight' && !e.ctrlKey && !e.shiftKey && !e.metaKey;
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
  if (hotkeyMode === 'custom') return customHotkey.code;
  return 'Space';
}

function joinWithSpace(existing: string, segment: string): string {
  const cleanSeg = segment.trim();
  if (!cleanSeg) return existing;
  if (!existing.trim()) return cleanSeg;
  return `${existing.trimEnd()} ${cleanSeg}`;
}

export function useDictationEngine({
  language,
  selectedDeviceId,
  hotkeyMode,
  customHotkey,
  captureMode,
  onSessionComplete,
}: UseDictationEngineOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isHandsFreeLocked, setIsHandsFreeLocked] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [sessionRawText, setSessionRawText] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [waveformBars, setWaveformBars] = useState<number[]>(IDLE_BARS);
  const [error, setError] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([]);

  const isSupported = Boolean(getSpeechRecognitionConstructor());

  const isRecordingRef = useRef(false);
  const isHandsFreeLockedRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);

  // Accumulated transcripts across continuous restarts
  const committedSessionRef = useRef<string>('');
  const currentRunFinalCountRef = useRef<number>(0);
  const currentRunTextRef = useRef<string>('');
  const latestInterimRef = useRef<string>('');

  // Wispr Flow smart shortcut state
  const holdActiveRef = useRef(false);
  const pressDownTimeRef = useRef<number>(0);
  const lastTapUpTimeRef = useRef<number>(0);
  const singleTapStopTimerRef = useRef<number | null>(null);
  const triggerSourceRef = useRef<DictationTriggerSource>('button');

  const onSessionCompleteRef = useRef(onSessionComplete);
  onSessionCompleteRef.current = onSessionComplete;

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

  const cleanupAudio = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setWaveformBars(IDLE_BARS);
  }, []);

  const resetSessionBuffers = useCallback(() => {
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
    isRecordingRef.current = false;
    isHandsFreeLockedRef.current = false;
    holdActiveRef.current = false;
    setIsRecording(false);
    setIsHandsFreeLocked(false);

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

    cleanupAudio();
    resetSessionBuffers();
  }, [cleanupAudio, resetSessionBuffers]);

  const finalizeSession = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    isHandsFreeLockedRef.current = false;
    holdActiveRef.current = false;
    setIsRecording(false);
    setIsHandsFreeLocked(false);

    if (singleTapStopTimerRef.current !== null) {
      window.clearTimeout(singleTapStopTimerRef.current);
      singleTapStopTimerRef.current = null;
    }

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

    cleanupAudio();

    const durationMs = startTimeRef.current ? Date.now() - startTimeRef.current : 0;
    const base = [committedSessionRef.current, currentRunTextRef.current]
      .filter((part) => part.trim().length > 0)
      .join(' ')
      .trim();

    const combinedRaw = [base, latestInterimRef.current]
      .filter((part) => part.trim().length > 0)
      .join(' ')
      .trim();

    const triggerSource = triggerSourceRef.current;
    resetSessionBuffers();

    if (combinedRaw.length > 0) {
      onSessionCompleteRef.current(combinedRaw, durationMs, { triggerSource });
    }
  }, [cleanupAudio, resetSessionBuffers]);

  const startRecording = useCallback(
    async (locked = false) => {
      if (isRecordingRef.current) return;

      const SpeechRecognitionCtor = getSpeechRecognitionConstructor();
      if (!SpeechRecognitionCtor) {
        setError(
          'Speech recognition is not supported in this browser. Try Chrome, Edge, or Safari for live voice capture.'
        );
        return;
      }

      setError(null);
      resetSessionBuffers();

      isRecordingRef.current = true;
      isHandsFreeLockedRef.current = locked;
      setIsRecording(true);
      setIsHandsFreeLocked(locked);
      startTimeRef.current = Date.now();

      timerRef.current = window.setInterval(() => {
        if (startTimeRef.current) {
          setElapsedMs(Date.now() - startTimeRef.current);
        }
      }, 100);

      // Start Web Audio waveform visualizer
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const audioConstraints: MediaTrackConstraints | boolean = selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : true;
          const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });

          if (!isRecordingRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          streamRef.current = stream;
          refreshDevices();

          const AudioContextCtor =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

          if (AudioContextCtor) {
            const ctx = new AudioContextCtor();
            audioCtxRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 128;
            analyser.smoothingTimeConstant = 0.72;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (!isRecordingRef.current) return;
              analyser.getByteFrequencyData(dataArray);

              const nextBars: number[] = [];
              const binStep = Math.max(1, Math.floor(dataArray.length / BAR_COUNT));
              for (let i = 0; i < BAR_COUNT; i++) {
                const value = dataArray[Math.min(dataArray.length - 1, i * binStep)] / 255;
                const centerWeight = 1 - Math.abs(i - (BAR_COUNT - 1) / 2) / BAR_COUNT;
                const level = Math.max(0.1, Math.min(1, value * (0.75 + centerWeight * 0.55)));
                nextBars.push(level);
              }
              setWaveformBars(nextBars);
              rafRef.current = requestAnimationFrame(tick);
            };
            rafRef.current = requestAnimationFrame(tick);
          }
        }
      } catch (err) {
        const domErr = err as DOMException;
        if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
          setError('Microphone permission denied. Allow microphone access in your browser settings.');
          finalizeSession();
          return;
        }
      }

      // Start Web Speech API Recognizer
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

          for (let i = 0; i < event.results.length; i++) {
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
          // Commit completed run text with a space before restarting continuous stream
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
    [finalizeSession, language, refreshDevices, resetSessionBuffers, selectedDeviceId]
  );

  const stopRecording = useCallback(() => {
    finalizeSession();
  }, [finalizeSession]);

  const toggleRecording = useCallback(() => {
    if (isRecordingRef.current) {
      stopRecording();
    } else {
      triggerSourceRef.current = 'button';
      startRecording(true);
    }
  }, [startRecording, stopRecording]);

  // Wispr Flow Dual Shortcut Listener: Hold-to-Talk + Double-Tap Hands-Free Lock + Esc Cancel
  useEffect(() => {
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

      // Smart mode: Hold-to-Talk + Double-Tap Hands-Free Lock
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
        // Double-tap detected -> lock into Hands-Free mode!
        holdActiveRef.current = false;
        isHandsFreeLockedRef.current = true;
        triggerSourceRef.current = 'double-tap';
        setIsHandsFreeLocked(true);
        if (!isRecordingRef.current) {
          startRecording(true);
        }
        return;
      }

      // First press: begin capture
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
          // User was holding-to-talk -> finalize immediately on release
          stopRecording();
        } else {
          // Short tap -> record tap timestamp and give 320ms window for a second tap to lock hands-free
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
      if ((captureMode === 'hold' || captureMode === 'smart') && holdActiveRef.current && !isHandsFreeLockedRef.current) {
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
      cleanupAudio();
    };
  }, [cleanupAudio]);

  return {
    isSupported,
    isRecording,
    isHandsFreeLocked,
    interimText,
    sessionRawText,
    elapsedMs,
    waveformBars,
    error,
    audioDevices,
    startRecording: () => startRecording(true),
    stopRecording,
    cancelRecording,
    toggleRecording,
    refreshDevices,
    clearError: () => setError(null),
  };
}
