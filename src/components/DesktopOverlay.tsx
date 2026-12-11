import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Check, Loader2, Mic, NotebookPen, Square, X } from 'lucide-react';
import type { OverlayState } from '../types/desktop';
import type { ToneMode } from '../types/dictation';
import { formatHotkeyLabel } from './Sidebar';

const TONE_LABELS: Record<ToneMode, string> = {
  clean: 'Clean',
  email: 'Email',
  chat: 'Chat',
  code: 'Code',
};

const TONE_DOT_COLORS: Record<ToneMode, string> = {
  clean: 'bg-zinc-400',
  email: 'bg-sky-400',
  chat: 'bg-emerald-400',
  code: 'bg-amber-400',
};

const WAVE_INDICES = [3, 8, 12, 16, 20];

const INITIAL_OVERLAY_STATE: OverlayState = {
  isRecording: false,
  isProcessing: false,
  isHandsFreeLocked: false,
  isNoteRecording: false,
  elapsedMs: 0,
  waveformBars: Array.from({ length: 24 }, () => 0.08),
  livePreviewText: '',
  lastToast: null,
  activeApp: null,
  activeTone: 'clean',
  theme: 'dark',
  hotkeyMode: 'right-alt',
  customHotkey: {
    code: 'F8',
    alt: false,
    ctrl: false,
    shift: false,
    meta: false,
    label: 'F8',
  },
  captureMode: 'smart',
  whisperStatus: {
    state: 'uninitialized',
    modelId: 'onnx-community/whisper-base.en',
    progress: 0,
    message: 'Offline Whisper ready',
    isCached: false,
  },
};

function formatClock(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const DesktopOverlay: React.FC = () => {
  const [state, setState] = useState<OverlayState>(INITIAL_OVERLAY_STATE);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const bubbleScrollRef = useRef<HTMLDivElement | null>(null);
  const desktopApi = window.pearlflowDesktop;

  useEffect(() => {
    const el = bubbleScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [state.livePreviewText, state.committedPreviewText, state.interimPreviewText]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
  }, [state.theme]);

  useEffect(() => {
    if (!desktopApi) return;
    const unsubState = desktopApi.onOverlayState((next) => {
      setState(next);
    });
    const unsubStatus = desktopApi.onWhisperStatus((whisperStatus) => {
      setState((prev) => ({ ...prev, whisperStatus }));
    });
    return () => {
      unsubState();
      unsubStatus();
    };
  }, [desktopApi]);

  const handleInteractiveEnter = () => {
    desktopApi?.setOverlayIgnoreMouseEvents(false);
  };

  const handleInteractiveLeave = () => {
    if (!dragStateRef.current) {
      desktopApi?.setOverlayIgnoreMouseEvents(true);
    }
  };

  const handleCapsulePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    desktopApi?.setOverlayIgnoreMouseEvents(false);
    suppressClickRef.current = false;
    dragStateRef.current = {
      startX: event.screenX,
      startY: event.screenY,
      lastX: event.screenX,
      lastY: event.screenY,
      moved: false,
    };

    const onMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (!drag) return;
      const totalDist = Math.abs(e.screenX - drag.startX) + Math.abs(e.screenY - drag.startY);
      if (!drag.moved && totalDist >= 5) {
        drag.moved = true;
        suppressClickRef.current = true;
      }
      if (drag.moved) {
        const dx = e.screenX - drag.lastX;
        const dy = e.screenY - drag.lastY;
        if (dx !== 0 || dy !== 0) {
          drag.lastX = e.screenX;
          drag.lastY = e.screenY;
          desktopApi?.moveOverlayBy(dx, dy);
        }
      }
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const guardAction = (fn: () => void) => {
    if (suppressClickRef.current) return;
    fn();
  };

  const hotkeyLabel = formatHotkeyLabel(state.hotkeyMode, state.customHotkey);
  const isDownloading = state.whisperStatus.state === 'downloading';
  const showMicroBubble =
    state.isRecording ||
    state.isProcessing ||
    isDownloading ||
    Boolean(state.lastToast);

  const committedText = state.committedPreviewText?.trim() ?? '';
  const interimText = state.interimPreviewText?.trim() ?? '';
  const hasSplitPreview = Boolean(committedText || interimText);
  const hasAnyHeardText = Boolean(hasSplitPreview || state.livePreviewText.trim());

  return (
    <div className="h-screen w-screen flex flex-col justify-start items-center pt-1.5 px-2 bg-transparent overflow-hidden select-none">
      {/* Clean 3-Icon Floating Capsule at Top-Center (iPhone Dynamic Island style) */}
      <div
        onPointerDown={handleCapsulePointerDown}
        onMouseEnter={handleInteractiveEnter}
        onMouseLeave={handleInteractiveLeave}
        onDoubleClick={() => desktopApi?.sendOverlayAction('open-studio')}
        onContextMenu={(e) => {
          e.preventDefault();
          desktopApi?.sendOverlayAction('hide-overlay');
        }}
        title={`Drag to move · Double-click for Studio · Right-click to hide · ${hotkeyLabel}`}
        className={`inline-flex items-center gap-1 rounded-full border p-1 shadow-2xl backdrop-blur-xl transition-all cursor-grab active:cursor-grabbing ${
          state.isNoteRecording
            ? 'border-emerald-500/60 bg-white/95 dark:bg-[#18181B]/95 ring-2 ring-emerald-500/25'
            : state.isRecording
            ? 'border-red-500/50 bg-white/95 dark:bg-[#18181B]/95 ring-2 ring-red-500/20'
            : state.isProcessing
            ? 'border-emerald-500/45 bg-white/95 dark:bg-[#18181B]/95'
            : 'border-zinc-200/90 dark:border-white/15 bg-white/92 dark:bg-[#111113]/92'
        }`}
      >
        {/* Icon 1: Dictate (Mic / Stop) or Discard Note (X) */}
        {state.isNoteRecording ? (
          <button
            type="button"
            onClick={() => guardAction(() => desktopApi?.sendOverlayAction('cancel-recording'))}
            title="Discard note capture (Esc)"
            aria-label="Discard note capture"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200/80 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => guardAction(() => desktopApi?.sendOverlayAction('toggle-recording'))}
            title={state.isRecording ? 'Stop & paste' : `Dictate (${hotkeyLabel})`}
            aria-label={state.isRecording ? 'Stop recording' : 'Start dictation'}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
              state.isRecording
                ? 'bg-red-500 text-white hover:bg-red-600'
                : state.isProcessing
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
            }`}
          >
            {state.isProcessing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : state.isRecording ? (
              <Square className="h-2.5 w-2.5 fill-current" />
            ) : (
              <Mic className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {/* Icon 2: Live Micro Waveform / Tone Cycle */}
        <button
          type="button"
          onClick={() => guardAction(() => desktopApi?.sendOverlayAction('cycle-tone'))}
          title={`Tone: ${TONE_LABELS[state.activeTone]} (click to cycle)`}
          aria-label={`Cycle tone (currently ${TONE_LABELS[state.activeTone]})`}
          className="relative flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200/80 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors"
        >
          {state.isRecording ? (
            <span className="flex items-center gap-[2px] h-3.5" aria-hidden="true">
              {WAVE_INDICES.map((barIdx, idx) => {
                const level = state.waveformBars[barIdx] ?? 0.2;
                return (
                  <span
                    key={idx}
                    style={{ transform: `scaleY(${Math.max(0.22, level)})` }}
                    className="h-3.5 w-[2px] rounded-full bg-emerald-500 origin-center transition-transform duration-75"
                  />
                );
              })}
            </span>
          ) : (
            <>
              <AudioLines className="h-3.5 w-3.5" />
              <span
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#111113] ${
                  TONE_DOT_COLORS[state.activeTone]
                }`}
              />
            </>
          )}
        </button>

        {/* Icon 3: Note Taker (Start / Stop Mic + System Capture; Right-click opens Notes tab) */}
        {state.isRecording && !state.isNoteRecording ? (
          <button
            type="button"
            onClick={() => guardAction(() => desktopApi?.sendOverlayAction('cancel-recording'))}
            title="Cancel (Esc)"
            aria-label="Cancel recording"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-200/80 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => guardAction(() => desktopApi?.sendOverlayAction('toggle-note-capture'))}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              desktopApi?.sendOverlayAction('open-notes');
            }}
            title={
              state.isNoteRecording
                ? 'Stop & save Note (with You / Other split)'
                : 'Note Taker (Click: Start Mic + System · Right-click: Open Notes)'
            }
            aria-label={state.isNoteRecording ? 'Stop Note Taker' : 'Start Note Taker'}
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
              state.isNoteRecording
                ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border-zinc-200/80 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-emerald-600 dark:hover:text-emerald-400'
            }`}
          >
            {state.isNoteRecording ? (
              <Square className="h-2.5 w-2.5 fill-current" />
            ) : (
              <NotebookPen className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Expanded Multi-Line Heard-Text Bubble below the 3-icon capsule */}
      {showMicroBubble && (
        <div
          onMouseEnter={handleInteractiveEnter}
          onMouseLeave={handleInteractiveLeave}
          onClick={() => {
            if (!state.isRecording && !state.isProcessing && state.lastToast?.includes('Note')) {
              desktopApi?.sendOverlayAction('open-notes');
            }
          }}
          className="mt-1.5 w-[356px] max-w-[calc(100vw-16px)] rounded-xl border border-zinc-200/90 dark:border-white/15 bg-white/95 dark:bg-[#141417]/95 px-3 py-2 shadow-xl backdrop-blur-md"
        >
          {state.isRecording || state.isProcessing ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`h-1.5 w-1.5 rounded-full animate-pulse shrink-0 ${
                      state.isProcessing
                        ? 'bg-emerald-500'
                        : state.isNoteRecording
                        ? 'bg-emerald-500'
                        : 'bg-red-500'
                    }`}
                  />
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                    {state.isNoteRecording
                      ? `NOTE ${formatClock(state.elapsedMs)}`
                      : formatClock(state.elapsedMs)}
                  </span>
                  {state.activeApp && !state.activeApp.isPearlflow && (
                    <span className="truncate font-mono text-zinc-500 dark:text-zinc-400">
                      → {state.activeApp.appName}
                    </span>
                  )}
                </div>
                <span className="font-mono text-zinc-500 dark:text-zinc-400 shrink-0">
                  {state.isProcessing
                    ? 'Finalizing…'
                    : state.isHandsFreeLocked
                    ? 'Hands-Free'
                    : 'Live'}
                </span>
              </div>

              <div
                ref={bubbleScrollRef}
                className="max-h-[124px] overflow-y-auto text-[12px] leading-relaxed whitespace-pre-wrap break-words pr-0.5"
              >
                {hasAnyHeardText ? (
                  hasSplitPreview ? (
                    <p className="text-zinc-900 dark:text-zinc-100">
                      {committedText && <span>{committedText}</span>}
                      {committedText && interimText ? ' ' : ''}
                      {interimText && (
                        <span className="text-zinc-500 dark:text-zinc-400">{interimText}</span>
                      )}
                      <span className="inline-block ml-1 h-2.5 w-1 rounded-full bg-emerald-500/80 animate-pulse align-middle" />
                    </p>
                  ) : (
                    <p className="text-zinc-900 dark:text-zinc-100">
                      {state.livePreviewText}
                      <span className="inline-block ml-1 h-2.5 w-1 rounded-full bg-emerald-500/80 animate-pulse align-middle" />
                    </p>
                  )
                ) : (
                  <p className="text-zinc-500 dark:text-zinc-400">
                    {state.isProcessing
                      ? 'Capturing last words…'
                      : state.isNoteRecording
                      ? 'Listening (You + Other)…'
                      : 'Listening…'}
                  </p>
                )}
              </div>
            </div>
          ) : isDownloading ? (
            <div className="flex items-center gap-2 text-[11px] text-zinc-700 dark:text-zinc-200">
              <Loader2 className="h-3 w-3 animate-spin text-zinc-500 shrink-0" />
              <span className="truncate">Model {state.whisperStatus.progress}%</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <Check className="h-3 w-3 shrink-0" />
              <span className="truncate">{state.lastToast}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
