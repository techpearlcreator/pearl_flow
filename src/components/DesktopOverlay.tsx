import React, { useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Check,
  GripVertical,
  Loader2,
  Mic,
  Square,
  X,
} from 'lucide-react';
import type { OverlayState } from '../types/desktop';
import type { ToneMode } from '../types/dictation';
import { formatHotkeyLabel } from './Sidebar';

const TONE_LABELS: Record<ToneMode, string> = {
  clean: 'Clean',
  email: 'Email',
  chat: 'Chat',
  code: 'Code',
};

const INITIAL_OVERLAY_STATE: OverlayState = {
  isRecording: false,
  isProcessing: false,
  isHandsFreeLocked: false,
  elapsedMs: 0,
  waveformBars: Array.from({ length: 24 }, () => 0.08),
  livePreviewText: '',
  lastToast: null,
  activeApp: null,
  activeTone: 'clean',
  theme: 'dark',
  hotkeyMode: 'ctrl-space',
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
  const dragPosRef = useRef<{ x: number; y: number } | null>(null);
  const desktopApi = window.pearlflowDesktop;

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
    if (!dragPosRef.current) {
      desktopApi?.setOverlayIgnoreMouseEvents(true);
    }
  };

  const handleDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    desktopApi?.setOverlayIgnoreMouseEvents(false);
    dragPosRef.current = { x: event.screenX, y: event.screenY };

    const onMove = (e: PointerEvent) => {
      if (!dragPosRef.current) return;
      const dx = e.screenX - dragPosRef.current.x;
      const dy = e.screenY - dragPosRef.current.y;
      if (dx !== 0 || dy !== 0) {
        dragPosRef.current = { x: e.screenX, y: e.screenY };
        desktopApi?.moveOverlayBy(dx, dy);
      }
    };

    const onUp = () => {
      dragPosRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const hotkeyLabel = formatHotkeyLabel(state.hotkeyMode, state.customHotkey);
  const isDownloading = state.whisperStatus.state === 'downloading';
  const showBubble =
    state.isRecording ||
    state.isProcessing ||
    isDownloading ||
    Boolean(state.lastToast);

  return (
    <div className="h-screen w-screen flex flex-col justify-end items-center px-3 pb-3 bg-transparent overflow-hidden">
      {/* Live Speech / Active App / Toast Bubble */}
      {showBubble && (
        <div
          onMouseEnter={handleInteractiveEnter}
          onMouseLeave={handleInteractiveLeave}
          className="mb-2 w-full max-w-[496px] rounded-xl border border-zinc-200/90 dark:border-white/15 bg-white/95 dark:bg-[#141417]/95 px-3.5 py-2 shadow-xl backdrop-blur-md"
        >
          {state.isRecording ? (
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {state.isHandsFreeLocked ? 'Hands-Free' : 'Listening'}
                  </span>
                  {state.activeApp && !state.activeApp.isPearlflow && (
                    <span className="truncate rounded bg-zinc-100 dark:bg-white/10 px-1.5 py-0.5 text-zinc-700 dark:text-zinc-200">
                      → {state.activeApp.appName}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-snug text-zinc-800 dark:text-zinc-100 line-clamp-2">
                  {state.livePreviewText ||
                    'Speak naturally — release key to paste directly...'}
                </p>
              </div>
              <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                Esc cancels
              </span>
            </div>
          ) : state.isProcessing ? (
            <div className="flex items-center gap-2 text-xs text-zinc-800 dark:text-zinc-100">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500 shrink-0" />
              <span>
                Transcribing offline
                {state.activeApp && !state.activeApp.isPearlflow
                  ? ` for ${state.activeApp.appName}`
                  : ''}
                ...
              </span>
            </div>
          ) : isDownloading ? (
            <div className="flex items-center justify-between gap-3 text-xs text-zinc-800 dark:text-zinc-100">
              <div className="flex items-center gap-2 min-w-0">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-500 shrink-0" />
                <span className="truncate">{state.whisperStatus.message}</span>
              </div>
              <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                {state.whisperStatus.progress}%
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{state.lastToast}</span>
            </div>
          )}
        </div>
      )}

      {/* Non-Stealing Always-On-Top Floating Pill */}
      <div
        onMouseEnter={handleInteractiveEnter}
        onMouseLeave={handleInteractiveLeave}
        className={`w-full max-w-[496px] flex items-center justify-between gap-2 rounded-2xl border px-2.5 py-1.5 shadow-2xl backdrop-blur-md transition-colors ${
          state.isRecording
            ? 'border-emerald-500/50 bg-white/95 dark:bg-[#18181B]/95'
            : 'border-zinc-200/90 dark:border-white/15 bg-white/95 dark:bg-[#111113]/95'
        }`}
      >
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onPointerDown={handleDragStart}
            title="Drag floating pill"
            aria-label="Drag floating pill"
            className="touch-none cursor-grab active:cursor-grabbing rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => desktopApi?.sendOverlayAction('toggle-recording')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              state.isRecording
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
            }`}
          >
            {state.isRecording ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Mic className="h-3 w-3" />
                <span>Dictate</span>
              </>
            )}
          </button>

          {state.isRecording && (
            <button
              type="button"
              onClick={() => desktopApi?.sendOverlayAction('cancel-recording')}
              title="Cancel (Esc)"
              aria-label="Cancel recording"
              className="rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-100 dark:bg-[#09090B] p-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Waveform */}
        <div
          aria-hidden="true"
          className="flex flex-1 items-center justify-center gap-0.5 h-6 px-1 overflow-hidden min-w-[3rem]"
        >
          {state.waveformBars.map((level, index) => (
            <span
              key={index}
              style={{
                transform: `scaleY(${state.isRecording ? level : 0.14})`,
              }}
              className={`h-5 w-1 rounded-full origin-center transition-transform duration-75 ${
                state.isRecording
                  ? 'bg-zinc-900 dark:bg-zinc-100'
                  : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {state.isRecording ? (
            <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400 pr-1">
              {formatClock(state.elapsedMs)}
            </span>
          ) : (
            <kbd className="hidden sm:inline-block rounded border border-zinc-300 dark:border-white/15 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-700 dark:text-zinc-300">
              {hotkeyLabel}
            </kbd>
          )}

          <button
            type="button"
            onClick={() => desktopApi?.sendOverlayAction('cycle-tone')}
            title="Cycle output tone"
            className="rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1E1E24]"
          >
            {TONE_LABELS[state.activeTone]}
          </button>

          <button
            type="button"
            onClick={() => desktopApi?.sendOverlayAction('open-studio')}
            title="Open Pearlflow Studio"
            aria-label="Open Pearlflow Studio"
            className="rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] p-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
          >
            <AppWindow className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
