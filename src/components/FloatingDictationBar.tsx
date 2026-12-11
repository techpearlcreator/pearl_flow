import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Copy,
  Mic,
  NotebookPen,
  PictureInPicture2,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { CaptureMode, CustomHotkey, HotkeyOption, ThemeMode, ToneMode } from '../types/dictation';
import { formatHotkeyLabel } from './Sidebar';

interface DocumentPictureInPictureApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

interface BarPosition {
  x: number;
  y: number;
}

const BAR_POS_STORAGE_KEY = 'pearlflow_bar_pos_v1';
const TONE_ORDER: ToneMode[] = ['clean', 'email', 'chat', 'code'];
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
const MINI_WAVE_INDICES = [3, 8, 12, 16, 20];

interface FloatingDictationBarProps {
  isRecording: boolean;
  isProcessing?: boolean;
  isNoteRecording: boolean;
  isHandsFreeLocked: boolean;
  elapsedMs: number;
  waveformBars: number[];
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  activeTone: ToneMode;
  theme: ThemeMode;
  livePreviewText: string;
  committedPreviewText?: string;
  interimPreviewText?: string;
  draftText: string;
  copied: boolean;
  isFloatingMode: boolean;
  onToggleRecording: () => void;
  onToggleNoteCapture: () => void;
  onOpenNotes: () => void;
  onCancelRecording: () => void;
  onToneChange: (tone: ToneMode) => void;
  onCopyDraft: () => void;
  onPiPBlocked: () => void;
  onCustomPositionChange?: (hasCustomPosition: boolean) => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function clampPosition(x: number, y: number, width: number, height: number): BarPosition {
  if (typeof window === 'undefined') return { x, y };
  const margin = 12;
  const maxX = Math.max(margin, window.innerWidth - width - margin);
  const maxY = Math.max(margin, window.innerHeight - height - margin);
  return {
    x: Math.min(Math.max(margin, x), maxX),
    y: Math.min(Math.max(margin, y), maxY),
  };
}

function loadSavedPosition(): BarPosition | null {
  try {
    const raw = localStorage.getItem(BAR_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BarPosition>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
      return clampPosition(parsed.x, parsed.y, 180, 56);
    }
    return null;
  } catch {
    return null;
  }
}

export const FloatingDictationBar: React.FC<FloatingDictationBarProps> = ({
  isRecording,
  isProcessing = false,
  isNoteRecording,
  isHandsFreeLocked,
  elapsedMs,
  waveformBars,
  hotkeyMode,
  customHotkey,
  captureMode,
  activeTone,
  theme,
  livePreviewText,
  committedPreviewText,
  interimPreviewText,
  draftText,
  copied,
  isFloatingMode,
  onToggleRecording,
  onToggleNoteCapture,
  onOpenNotes,
  onCancelRecording,
  onToneChange,
  onCopyDraft,
  onPiPBlocked,
  onCustomPositionChange,
}) => {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [position, setPosition] = useState<BarPosition | null>(loadSavedPosition);
  const [isDragging, setIsDragging] = useState(false);

  const barWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragMetaRef = useRef<{
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const pipBtnRef = useRef<HTMLButtonElement | null>(null);
  const pipToneBtnRef = useRef<HTMLButtonElement | null>(null);
  const pipWaveRefs = useRef<HTMLSpanElement[]>([]);
  const bubbleScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = bubbleScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [livePreviewText, committedPreviewText, interimPreviewText]);

  const toggleRecordingRef = useRef(onToggleRecording);
  toggleRecordingRef.current = onToggleRecording;

  const toneCycleRef = useRef<() => void>(() => {});
  toneCycleRef.current = () => {
    const idx = TONE_ORDER.indexOf(activeTone);
    const next = TONE_ORDER[(idx + 1) % TONE_ORDER.length];
    onToneChange(next);
  };

  useEffect(() => {
    onCustomPositionChange?.(position !== null);
  }, [onCustomPositionChange, position]);

  useEffect(() => {
    if (!position) return;
    const handleResize = () => {
      const rect = barWrapperRef.current?.getBoundingClientRect();
      const width = rect?.width ?? 180;
      const height = rect?.height ?? 56;
      setPosition((prev) => (prev ? clampPosition(prev.x, prev.y, width, height) : null));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [position]);

  const handleCapsulePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const rect = barWrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    suppressClickRef.current = false;
    dragMetaRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };

    const handlePointerMove = (e: PointerEvent) => {
      const meta = dragMetaRef.current;
      if (!meta) return;
      const dist = Math.abs(e.clientX - meta.startX) + Math.abs(e.clientY - meta.startY);
      if (!meta.moved && dist >= 5) {
        meta.moved = true;
        suppressClickRef.current = true;
        setIsDragging(true);
      }
      if (meta.moved) {
        const next = clampPosition(
          e.clientX - meta.dx,
          e.clientY - meta.dy,
          meta.width,
          meta.height
        );
        setPosition(next);
      }
    };

    const handlePointerUp = () => {
      const moved = dragMetaRef.current?.moved ?? false;
      dragMetaRef.current = null;
      setIsDragging(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      if (moved) {
        setPosition((current) => {
          if (current) {
            try {
              localStorage.setItem(BAR_POS_STORAGE_KEY, JSON.stringify(current));
            } catch {
              // Ignore storage quota issues
            }
          }
          return current;
        });
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  const guardAction = (fn: () => void) => {
    if (suppressClickRef.current) return;
    fn();
  };

  const handleResetPosition = useCallback(() => {
    setPosition(null);
    try {
      localStorage.removeItem(BAR_POS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleCycleTone = () => {
    const idx = TONE_ORDER.indexOf(activeTone);
    const next = TONE_ORDER[(idx + 1) % TONE_ORDER.length];
    onToneChange(next);
  };

  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    const isDark = theme === 'dark';
    pipWindow.document.body.style.background = isDark ? '#111113' : '#FAFAFA';
    pipWindow.document.body.style.color = isDark ? '#FAFAFA' : '#18181B';

    if (pipBtnRef.current) {
      pipBtnRef.current.textContent = isRecording ? '■' : '●';
      pipBtnRef.current.title = isRecording ? 'Stop dictation' : 'Start dictation';
      pipBtnRef.current.style.background = isRecording
        ? '#EF4444'
        : isDark
        ? '#F4F4F5'
        : '#18181B';
      pipBtnRef.current.style.color = isRecording
        ? '#FFFFFF'
        : isDark
        ? '#09090B'
        : '#FFFFFF';
    }

    if (pipToneBtnRef.current) {
      pipToneBtnRef.current.textContent = TONE_LABELS[activeTone][0];
      pipToneBtnRef.current.title = `Tone: ${TONE_LABELS[activeTone]}`;
      pipToneBtnRef.current.style.background = isDark ? '#18181B' : '#FFFFFF';
      pipToneBtnRef.current.style.color = isDark ? '#E4E4E7' : '#27272A';
      pipToneBtnRef.current.style.borderColor = isDark
        ? 'rgba(255,255,255,0.14)'
        : '#E4E4E7';
    }

    const sampledIndices = [3, 8, 12, 16, 20];
    pipWaveRefs.current.forEach((barEl, i) => {
      if (!barEl) return;
      const level = waveformBars[sampledIndices[i]] ?? 0.2;
      barEl.style.transform = `scaleY(${isRecording ? Math.max(0.22, level) : 0.22})`;
      barEl.style.background = isRecording
        ? '#10B981'
        : isDark
        ? '#3F3F46'
        : '#D4D4D8';
    });
  }, [activeTone, isRecording, pipWindow, theme, waveformBars]);

  useEffect(() => {
    return () => {
      if (pipWindow && !pipWindow.closed) {
        pipWindow.close();
      }
    };
  }, [pipWindow]);

  const handleOpenPiP = async () => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }

    const api = (
      window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi }
    ).documentPictureInPicture;
    if (!api) {
      onPiPBlocked();
      return;
    }

    try {
      const win = await api.requestWindow({ width: 170, height: 52 });
      const isDark = theme === 'dark';
      win.document.title = 'Pearlflow Mini';
      win.document.body.style.margin = '0';
      win.document.body.style.background = isDark ? '#111113' : '#FAFAFA';
      win.document.body.style.color = isDark ? '#FAFAFA' : '#18181B';
      win.document.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      win.document.body.style.display = 'flex';
      win.document.body.style.alignItems = 'center';
      win.document.body.style.justifyContent = 'center';
      win.document.body.style.gap = '8px';
      win.document.body.style.height = '100vh';
      win.document.body.style.boxSizing = 'border-box';

      const btn = win.document.createElement('button');
      btn.textContent = isRecording ? '■' : '●';
      btn.style.width = '30px';
      btn.style.height = '30px';
      btn.style.borderRadius = '999px';
      btn.style.border = 'none';
      btn.style.fontSize = '12px';
      btn.style.cursor = 'pointer';
      btn.onclick = () => toggleRecordingRef.current();
      pipBtnRef.current = btn;

      const waveWrap = win.document.createElement('div');
      waveWrap.style.display = 'flex';
      waveWrap.style.alignItems = 'center';
      waveWrap.style.gap = '2px';
      waveWrap.style.height = '18px';
      pipWaveRefs.current = [];
      for (let i = 0; i < 5; i += 1) {
        const bar = win.document.createElement('span');
        bar.style.width = '2px';
        bar.style.height = '16px';
        bar.style.borderRadius = '999px';
        bar.style.transformOrigin = 'center';
        bar.style.transition = 'transform 75ms linear';
        bar.style.transform = 'scaleY(0.22)';
        bar.style.background = isDark ? '#3F3F46' : '#D4D4D8';
        pipWaveRefs.current.push(bar);
        waveWrap.appendChild(bar);
      }

      const toneBtn = win.document.createElement('button');
      toneBtn.textContent = TONE_LABELS[activeTone][0];
      toneBtn.style.width = '30px';
      toneBtn.style.height = '30px';
      toneBtn.style.borderRadius = '999px';
      toneBtn.style.border = '1px solid';
      toneBtn.style.fontSize = '11px';
      toneBtn.style.fontWeight = '700';
      toneBtn.style.cursor = 'pointer';
      toneBtn.onclick = () => toneCycleRef.current();
      pipToneBtnRef.current = toneBtn;

      win.document.body.appendChild(btn);
      win.document.body.appendChild(waveWrap);
      win.document.body.appendChild(toneBtn);

      win.addEventListener('pagehide', () => {
        pipBtnRef.current = null;
        pipToneBtnRef.current = null;
        pipWaveRefs.current = [];
        setPipWindow(null);
      });

      setPipWindow(win);
    } catch {
      onPiPBlocked();
    }
  };

  const hotkeyLabel = formatHotkeyLabel(hotkeyMode, customHotkey);
  const hasDraft = Boolean(draftText.trim());
  const isLiveOrFinalizing = isRecording || isProcessing;
  const showFloatingBubble =
    (isFloatingMode || position !== null || isLiveOrFinalizing) &&
    (isLiveOrFinalizing || (isFloatingMode && hasDraft));

  const committedClean = committedPreviewText?.trim() ?? '';
  const interimClean = interimPreviewText?.trim() ?? '';
  const hasSplitPreview = Boolean(committedClean || interimClean);
  const hasHeardText = Boolean(hasSplitPreview || livePreviewText.trim());

  const dockedPositionClasses = isFloatingMode
    ? 'top-3.5 left-1/2 -translate-x-1/2'
    : 'top-2.5 left-1/2 -translate-x-1/2 lg:left-[calc(50%+8rem)]';

  return (
    <div
      ref={barWrapperRef}
      style={position ? { left: `${position.x}px`, top: `${position.y}px` } : undefined}
      className={`fixed z-40 flex flex-col items-center ${
        position ? '' : dockedPositionClasses
      } ${isDragging ? 'select-none' : ''}`}
    >
      {/* Clean 3-Icon Floating Capsule at Top-Center */}
      <div
        onPointerDown={handleCapsulePointerDown}
        title={`Drag capsule · ${captureMode === 'toggle' ? 'Tap' : 'Hold / 2×'} ${hotkeyLabel}`}
        className={`inline-flex items-center gap-1 rounded-full border p-1 shadow-2xl backdrop-blur-xl transition-all cursor-grab active:cursor-grabbing ${
          isRecording
            ? 'border-red-500/50 bg-white/95 dark:bg-[#18181B]/95 ring-2 ring-red-500/20'
            : 'border-zinc-200/90 dark:border-white/15 bg-white/95 dark:bg-[#111113]/95'
        } ${isDragging ? 'ring-2 ring-zinc-400/50 dark:ring-white/25' : ''}`}
      >
        {isNoteRecording ? (
          <button
            type="button"
            onClick={() => guardAction(onCancelRecording)}
            title="Discard note capture (Esc)"
            aria-label="Discard note capture"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200/80 dark:border-white/12 bg-zinc-50 dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => guardAction(onToggleRecording)}
            title={isRecording ? 'Stop recording' : `Dictate (${hotkeyLabel})`}
            aria-label={isRecording ? 'Stop recording' : 'Start dictation'}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              isRecording
                ? 'bg-red-500 text-white hover:bg-red-600'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
            }`}
          >
            {isRecording ? (
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            ) : (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => guardAction(handleCycleTone)}
          title={`Tone: ${TONE_LABELS[activeTone]} (click to cycle)`}
          aria-label={`Cycle tone (${TONE_LABELS[activeTone]})`}
          className="relative flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200/80 dark:border-white/12 bg-zinc-50 dark:bg-[#18181B] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/10 transition-colors"
        >
          {isRecording ? (
            <span className="flex items-center gap-[2px] h-4" aria-hidden="true">
              {MINI_WAVE_INDICES.map((barIdx, i) => {
                const level = waveformBars[barIdx] ?? 0.22;
                return (
                  <span
                    key={i}
                    style={{ transform: `scaleY(${Math.max(0.22, level)})` }}
                    className="h-3.5 w-[2px] rounded-full bg-emerald-500 origin-center transition-transform duration-75"
                  />
                );
              })}
            </span>
          ) : (
            <>
              <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
              <span
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#111113] ${
                  TONE_DOT_COLORS[activeTone]
                }`}
              />
            </>
          )}
        </button>

        {isRecording && !isNoteRecording ? (
          <button
            type="button"
            onClick={() => guardAction(onCancelRecording)}
            title="Cancel recording (Esc)"
            aria-label="Cancel recording"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200/80 dark:border-white/12 bg-zinc-50 dark:bg-[#18181B] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => guardAction(onToggleNoteCapture)}
            onContextMenu={(e) => {
              e.preventDefault();
              onOpenNotes();
            }}
            title={
              isNoteRecording
                ? 'Stop & save Note'
                : 'Note Taker (Click: Start Note Capture · Right-click: Open Notes)'
            }
            aria-label={isNoteRecording ? 'Stop Note Taker' : 'Start Note Taker'}
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
              isNoteRecording
                ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border-zinc-200/80 dark:border-white/12 bg-zinc-50 dark:bg-[#18181B] text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400'
            }`}
          >
            {isNoteRecording ? (
              <Square className="h-3 w-3 fill-current" />
            ) : (
              <NotebookPen className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {position && !isRecording && (
          <button
            type="button"
            onClick={() => guardAction(handleResetPosition)}
            title="Reset capsule position"
            aria-label="Reset capsule position"
            className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>

      {showFloatingBubble && (
        <div
          role="status"
          aria-live="polite"
          className="mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-zinc-200 dark:border-white/15 bg-white/95 dark:bg-[#141417]/95 px-3 py-2 shadow-xl backdrop-blur-md"
        >
          {isLiveOrFinalizing ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full animate-pulse shrink-0 ${
                      isProcessing ? 'bg-emerald-500' : 'bg-red-500'
                    }`}
                  />
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                    {formatClock(elapsedMs)}
                  </span>
                </div>
                <span className="font-mono text-zinc-500 dark:text-zinc-400">
                  {isProcessing
                    ? 'Finalizing…'
                    : isHandsFreeLocked
                    ? 'Hands-Free Live'
                    : 'Live'}
                </span>
              </div>
              <div
                ref={bubbleScrollRef}
                className="max-h-32 overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap break-words"
              >
                {hasHeardText ? (
                  hasSplitPreview ? (
                    <p className="text-zinc-900 dark:text-zinc-100">
                      {committedClean && <span>{committedClean}</span>}
                      {committedClean && interimClean ? ' ' : ''}
                      {interimClean && (
                        <span className="text-zinc-500 dark:text-zinc-400">{interimClean}</span>
                      )}
                      <span className="inline-block ml-1 h-2.5 w-1 rounded-full bg-emerald-500/80 animate-pulse align-middle" />
                    </p>
                  ) : (
                    <p className="text-zinc-900 dark:text-zinc-100">
                      {livePreviewText}
                      <span className="inline-block ml-1 h-2.5 w-1 rounded-full bg-emerald-500/80 animate-pulse align-middle" />
                    </p>
                  )
                ) : (
                  <p className="text-zinc-500 dark:text-zinc-400">
                    {isProcessing
                      ? 'Capturing last words…'
                      : isHandsFreeLocked
                      ? 'Hands-Free Live…'
                      : 'Listening…'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-zinc-700 dark:text-zinc-200 line-clamp-1">
                {draftText}
              </p>
              <button
                type="button"
                onClick={onCopyDraft}
                title="Copy transcript"
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-800 dark:text-zinc-100 shrink-0"
              >
                {copied ? <Check className="h-2.5 w-2.5 text-emerald-500" /> : <Copy className="h-2.5 w-2.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {!isRecording && !isFloatingMode && (
        <button
          type="button"
          onClick={handleOpenPiP}
          title={pipWindow ? 'Close Picture-in-Picture mini capsule' : 'Pop out Mini PiP capsule'}
          aria-label="Pop out Mini PiP capsule"
          className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
        >
          <PictureInPicture2 className="h-2.5 w-2.5" />
          <span>{hotkeyLabel}</span>
        </button>
      )}
    </div>
  );
};
