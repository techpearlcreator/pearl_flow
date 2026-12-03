import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  Check,
  Copy,
  GripVertical,
  Maximize2,
  Mic,
  Minimize2,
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

interface FloatingDictationBarProps {
  isRecording: boolean;
  isHandsFreeLocked: boolean;
  elapsedMs: number;
  waveformBars: number[];
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  activeTone: ToneMode;
  theme: ThemeMode;
  livePreviewText: string;
  draftText: string;
  copied: boolean;
  isFloatingMode: boolean;
  onToggleRecording: () => void;
  onCancelRecording: () => void;
  onToneChange: (tone: ToneMode) => void;
  onCopyDraft: () => void;
  onToggleFloatingMode: () => void;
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
      return clampPosition(parsed.x, parsed.y, 560, 72);
    }
    return null;
  } catch {
    return null;
  }
}

export const FloatingDictationBar: React.FC<FloatingDictationBarProps> = ({
  isRecording,
  isHandsFreeLocked,
  elapsedMs,
  waveformBars,
  hotkeyMode,
  customHotkey,
  captureMode,
  activeTone,
  theme,
  livePreviewText,
  draftText,
  copied,
  isFloatingMode,
  onToggleRecording,
  onCancelRecording,
  onToneChange,
  onCopyDraft,
  onToggleFloatingMode,
  onPiPBlocked,
  onCustomPositionChange,
}) => {
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [position, setPosition] = useState<BarPosition | null>(loadSavedPosition);
  const [isDragging, setIsDragging] = useState(false);

  const barWrapperRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number; width: number; height: number } | null>(
    null
  );
  const pipBtnRef = useRef<HTMLButtonElement | null>(null);
  const pipCopyBtnRef = useRef<HTMLButtonElement | null>(null);
  const pipToneBtnRef = useRef<HTMLButtonElement | null>(null);
  const pipWaveRefs = useRef<HTMLSpanElement[]>([]);

  const toggleRecordingRef = useRef(onToggleRecording);
  toggleRecordingRef.current = onToggleRecording;

  const copyDraftRef = useRef(onCopyDraft);
  copyDraftRef.current = onCopyDraft;

  const toneCycleRef = useRef<() => void>(() => {});
  toneCycleRef.current = () => {
    const idx = TONE_ORDER.indexOf(activeTone);
    const next = TONE_ORDER[(idx + 1) % TONE_ORDER.length];
    onToneChange(next);
  };

  useEffect(() => {
    onCustomPositionChange?.(position !== null);
  }, [onCustomPositionChange, position]);

  // Re-clamp dragged bar if viewport resizes
  useEffect(() => {
    if (!position) return;
    const handleResize = () => {
      const rect = barWrapperRef.current?.getBoundingClientRect();
      const width = rect?.width ?? 560;
      const height = rect?.height ?? 68;
      setPosition((prev) => (prev ? clampPosition(prev.x, prev.y, width, height) : null));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [position]);

  // Pointer drag lifecycle
  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (event: PointerEvent) => {
      const offset = dragOffsetRef.current;
      if (!offset) return;
      const next = clampPosition(
        event.clientX - offset.dx,
        event.clientY - offset.dy,
        offset.width,
        offset.height
      );
      setPosition(next);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      dragOffsetRef.current = null;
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
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging]);

  const handleDragStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    const rect = barWrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.preventDefault();
    dragOffsetRef.current = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    setPosition(clampPosition(rect.left, rect.top, rect.width, rect.height));
    setIsDragging(true);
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

  // Sync live state & waveform bars to Document PiP window when open
  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;
    const isDark = theme === 'dark';
    pipWindow.document.body.style.background = isDark ? '#09090B' : '#FAFAFA';
    pipWindow.document.body.style.color = isDark ? '#FAFAFA' : '#18181B';

    if (pipBtnRef.current) {
      pipBtnRef.current.textContent = isRecording ? 'Stop' : 'Dictate';
      pipBtnRef.current.style.background = isRecording
        ? '#DC2626'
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
      pipToneBtnRef.current.textContent = TONE_LABELS[activeTone];
      pipToneBtnRef.current.style.background = isDark ? '#18181B' : '#FFFFFF';
      pipToneBtnRef.current.style.color = isDark ? '#E4E4E7' : '#27272A';
      pipToneBtnRef.current.style.borderColor = isDark
        ? 'rgba(255,255,255,0.14)'
        : '#E4E4E7';
    }

    if (pipCopyBtnRef.current) {
      const hasText = Boolean(draftText.trim());
      pipCopyBtnRef.current.disabled = !hasText;
      pipCopyBtnRef.current.textContent = copied ? 'Copied' : 'Copy';
      pipCopyBtnRef.current.style.opacity = hasText ? '1' : '0.45';
      pipCopyBtnRef.current.style.background = isDark ? '#18181B' : '#FFFFFF';
      pipCopyBtnRef.current.style.color = copied
        ? isDark
          ? '#34D399'
          : '#059669'
        : isDark
        ? '#E4E4E7'
        : '#27272A';
      pipCopyBtnRef.current.style.borderColor = isDark
        ? 'rgba(255,255,255,0.14)'
        : '#E4E4E7';
    }

    const statusEl = pipWindow.document.getElementById('pearlflow-pip-status');
    if (statusEl) {
      statusEl.style.color = isRecording
        ? isDark
          ? '#34D399'
          : '#059669'
        : isDark
        ? '#A1A1AA'
        : '#52525B';
      statusEl.textContent = isRecording
        ? `${isHandsFreeLocked ? 'Hands-Free' : 'Listening'} · ${formatClock(elapsedMs)}`
        : 'Ready';
    }

    const sampledIndices = [2, 5, 8, 11, 13, 16, 19, 21];
    pipWaveRefs.current.forEach((barEl, i) => {
      if (!barEl) return;
      const level = waveformBars[sampledIndices[i]] ?? 0.14;
      barEl.style.transform = `scaleY(${isRecording ? level : 0.16})`;
      barEl.style.background = isRecording
        ? isDark
          ? '#F4F4F5'
          : '#18181B'
        : isDark
        ? '#3F3F46'
        : '#D4D4D8';
    });
  }, [
    activeTone,
    copied,
    draftText,
    elapsedMs,
    isHandsFreeLocked,
    isRecording,
    pipWindow,
    theme,
    waveformBars,
  ]);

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
      const win = await api.requestWindow({ width: 410, height: 88 });
      const isDark = theme === 'dark';
      win.document.title = 'Pearlflow Floating Bar';
      win.document.body.style.margin = '0';
      win.document.body.style.background = isDark ? '#09090B' : '#FAFAFA';
      win.document.body.style.color = isDark ? '#FAFAFA' : '#18181B';
      win.document.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      win.document.body.style.display = 'flex';
      win.document.body.style.alignItems = 'center';
      win.document.body.style.justifyContent = 'space-between';
      win.document.body.style.gap = '10px';
      win.document.body.style.padding = '0 14px';
      win.document.body.style.height = '100vh';
      win.document.body.style.boxSizing = 'border-box';

      const left = win.document.createElement('div');
      left.style.display = 'flex';
      left.style.flexDirection = 'column';
      left.style.gap = '2px';
      left.style.minWidth = '86px';

      const title = win.document.createElement('span');
      title.textContent = 'Pearlflow';
      title.style.fontSize = '12px';
      title.style.fontWeight = '600';

      const status = win.document.createElement('span');
      status.id = 'pearlflow-pip-status';
      status.textContent = isRecording
        ? `${isHandsFreeLocked ? 'Hands-Free' : 'Listening'} · ${formatClock(elapsedMs)}`
        : 'Ready';
      status.style.fontSize = '11px';
      status.style.fontFamily = 'ui-monospace, SFMono-Regular, monospace';
      status.style.color = isDark ? '#A1A1AA' : '#52525B';

      left.appendChild(title);
      left.appendChild(status);

      const waveWrap = win.document.createElement('div');
      waveWrap.style.display = 'flex';
      waveWrap.style.alignItems = 'center';
      waveWrap.style.gap = '3px';
      waveWrap.style.height = '26px';
      pipWaveRefs.current = [];
      for (let i = 0; i < 8; i += 1) {
        const bar = win.document.createElement('span');
        bar.style.width = '3px';
        bar.style.height = '22px';
        bar.style.borderRadius = '999px';
        bar.style.transformOrigin = 'center';
        bar.style.transition = 'transform 75ms linear';
        bar.style.transform = 'scaleY(0.16)';
        bar.style.background = isDark ? '#3F3F46' : '#D4D4D8';
        pipWaveRefs.current.push(bar);
        waveWrap.appendChild(bar);
      }

      const actions = win.document.createElement('div');
      actions.style.display = 'flex';
      actions.style.alignItems = 'center';
      actions.style.gap = '6px';

      const toneBtn = win.document.createElement('button');
      toneBtn.textContent = TONE_LABELS[activeTone];
      toneBtn.style.border = '1px solid';
      toneBtn.style.borderRadius = '8px';
      toneBtn.style.padding = '7px 9px';
      toneBtn.style.fontSize = '11px';
      toneBtn.style.fontWeight = '600';
      toneBtn.style.cursor = 'pointer';
      toneBtn.onclick = () => toneCycleRef.current();
      pipToneBtnRef.current = toneBtn;

      const copyBtn = win.document.createElement('button');
      copyBtn.textContent = copied ? 'Copied' : 'Copy';
      copyBtn.style.border = '1px solid';
      copyBtn.style.borderRadius = '8px';
      copyBtn.style.padding = '7px 9px';
      copyBtn.style.fontSize = '11px';
      copyBtn.style.fontWeight = '600';
      copyBtn.style.cursor = 'pointer';
      copyBtn.onclick = () => copyDraftRef.current();
      pipCopyBtnRef.current = copyBtn;

      const btn = win.document.createElement('button');
      btn.textContent = isRecording ? 'Stop' : 'Dictate';
      btn.style.background = isRecording
        ? '#DC2626'
        : isDark
        ? '#F4F4F5'
        : '#18181B';
      btn.style.color = isRecording ? '#FFFFFF' : isDark ? '#09090B' : '#FFFFFF';
      btn.style.border = 'none';
      btn.style.borderRadius = '8px';
      btn.style.padding = '8px 13px';
      btn.style.fontSize = '12px';
      btn.style.fontWeight = '600';
      btn.style.cursor = 'pointer';
      btn.onclick = () => toggleRecordingRef.current();
      pipBtnRef.current = btn;

      actions.appendChild(toneBtn);
      actions.appendChild(copyBtn);
      actions.appendChild(btn);

      win.document.body.appendChild(left);
      win.document.body.appendChild(waveWrap);
      win.document.body.appendChild(actions);

      win.addEventListener('pagehide', () => {
        pipBtnRef.current = null;
        pipCopyBtnRef.current = null;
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
  const showFloatingBubble =
    (isFloatingMode || position !== null) && (isRecording || (isFloatingMode && hasDraft));

  const dockedPositionClasses = isFloatingMode
    ? 'bottom-6 left-1/2 -translate-x-1/2'
    : 'bottom-5 left-1/2 -translate-x-1/2 lg:left-[calc(50%+8rem)]';

  return (
    <div
      ref={barWrapperRef}
      style={position ? { left: `${position.x}px`, top: `${position.y}px` } : undefined}
      className={`fixed z-40 w-[calc(100%-1.5rem)] max-w-[40rem] ${
        position ? '' : dockedPositionClasses
      } ${isDragging ? 'select-none' : ''}`}
    >
      {/* Anchored Live Speech / Output Bubble when Floating or Dragged */}
      {showFloatingBubble && (
        <div
          role="status"
          aria-live="polite"
          className="mb-2.5 rounded-xl border border-zinc-200 dark:border-white/15 bg-white/95 dark:bg-[#141417]/95 px-3.5 py-2.5 shadow-xl backdrop-blur-md"
        >
          {isRecording ? (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {isHandsFreeLocked ? 'Hands-Free Live' : 'Listening Live'}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-800 dark:text-zinc-100 line-clamp-2">
                  {livePreviewText ||
                    'Speak naturally — say "comma", "next line", or "scratch that"...'}
                </p>
              </div>
              <span className="text-[11px] font-mono text-zinc-400 shrink-0">Esc cancels</span>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Latest ({TONE_LABELS[activeTone]})
                </p>
                <p className="mt-0.5 text-xs text-zinc-800 dark:text-zinc-200 line-clamp-2 whitespace-pre-wrap">
                  {draftText}
                </p>
              </div>
              <button
                type="button"
                onClick={onCopyDraft}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-[#1F1F24] shrink-0 whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Tactile Floating Bar */}
      <div
        className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2 shadow-2xl backdrop-blur-md transition-colors duration-150 ${
          isRecording
            ? 'border-zinc-500 dark:border-white/30 bg-white/95 dark:bg-[#18181B]/95'
            : 'border-zinc-200 dark:border-white/15 bg-white/95 dark:bg-[#111113]/95'
        } ${isDragging ? 'ring-2 ring-zinc-400/50 dark:ring-white/25' : ''}`}
      >
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Drag Handle */}
          <button
            type="button"
            onPointerDown={handleDragStart}
            title="Drag floating bar anywhere on screen"
            aria-label="Drag floating bar"
            className="touch-none cursor-grab active:cursor-grabbing rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleRecording}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
              isRecording
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dictate</span>
              </>
            )}
          </button>

          {isRecording && (
            <button
              type="button"
              onClick={onCancelRecording}
              title="Cancel recording (Esc)"
              aria-label="Cancel recording"
              className="rounded-xl border border-zinc-200 dark:border-white/12 bg-zinc-100 dark:bg-[#09090B] p-2 text-zinc-600 dark:text-zinc-400 transition-colors hover:text-zinc-900 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Live Web Audio FFT Waveform */}
        <div
          aria-hidden="true"
          className="flex flex-1 items-center justify-center gap-1 h-7 px-1 overflow-hidden min-w-[4rem]"
        >
          {waveformBars.map((level, index) => (
            <span
              key={index}
              style={{
                transform: `scaleY(${isRecording ? level : 0.14})`,
              }}
              className={`h-6 w-1 rounded-full origin-center transition-transform duration-75 ${
                isRecording
                  ? 'bg-zinc-900 dark:bg-zinc-100'
                  : 'bg-zinc-300 dark:bg-zinc-700'
              }`}
            />
          ))}
        </div>

        {/* Status / Tone Cycle / Quick Copy / Float & Pop-Out Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isRecording ? (
            <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap pr-1">
              <span>{isHandsFreeLocked ? 'Hands-Free' : 'Listening'}</span>
              <span aria-hidden="true">·</span>
              <span>{formatClock(elapsedMs)}</span>
            </div>
          ) : (
            <>
              <div className="hidden md:flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap mr-0.5">
                <span>{captureMode === 'toggle' ? 'Tap' : 'Hold/2×'}</span>
                <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[11px] text-zinc-900 dark:text-zinc-100">
                  {hotkeyLabel}
                </kbd>
              </div>

              <button
                type="button"
                onClick={handleCycleTone}
                title="Click to cycle output tone"
                className="rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1E1E24] transition-colors whitespace-nowrap shrink-0"
              >
                {TONE_LABELS[activeTone]}
              </button>

              {hasDraft && (
                <button
                  type="button"
                  onClick={onCopyDraft}
                  title="Copy dictated text"
                  aria-label="Copy dictated text"
                  className="rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] p-1.5 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition-colors"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </>
          )}

          {position && (
            <button
              type="button"
              onClick={handleResetPosition}
              title="Snap bar back to center"
              aria-label="Snap bar back to center"
              className="rounded-lg border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFloatingMode}
            title={isFloatingMode ? 'Return to full studio' : 'Experience Floating Bar mode'}
            aria-label={isFloatingMode ? 'Return to full studio' : 'Experience Floating Bar mode'}
            className={`rounded-lg border p-1.5 transition-colors ${
              isFloatingMode
                ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950'
                : 'border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {isFloatingMode ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenPiP}
            title={pipWindow ? 'Close desktop mini bar' : 'Pop out floating mini bar window'}
            aria-label={pipWindow ? 'Close desktop mini bar' : 'Pop out floating mini bar window'}
            className={`rounded-lg border p-1.5 transition-colors ${
              pipWindow
                ? 'border-zinc-400 dark:border-white/30 bg-zinc-100 dark:bg-white/15 text-zinc-900 dark:text-white'
                : 'border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#09090B] text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white'
            }`}
          >
            {pipWindow ? (
              <AppWindow className="h-3.5 w-3.5" />
            ) : (
              <PictureInPicture2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
