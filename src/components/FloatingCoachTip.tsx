import React from 'react';
import { Sparkles, X } from 'lucide-react';
import { CaptureMode, CustomHotkey, HotkeyOption } from '../types/dictation';
import { SmartTipId } from '../utils/storage';
import { formatHotkeyLabel } from './Sidebar';

interface FloatingCoachTipProps {
  activeTip: SmartTipId | null;
  isRecording: boolean;
  isHandsFreeLocked: boolean;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  onDismissTip: (tipId: SmartTipId) => void;
  onTryFloatingBar?: () => void;
}

export const FloatingCoachTip: React.FC<FloatingCoachTipProps> = ({
  activeTip,
  isRecording,
  isHandsFreeLocked,
  hotkeyMode,
  customHotkey,
  captureMode,
  onDismissTip,
  onTryFloatingBar,
}) => {
  const hotkey = formatHotkeyLabel(hotkeyMode, customHotkey);

  // Subtle live hint while actively speaking
  if (isRecording) {
    const liveMessage = isHandsFreeLocked
      ? `Hands-Free locked · Tap ${hotkey} to finish · Esc to cancel`
      : captureMode === 'toggle'
      ? `Listening · Tap ${hotkey} to stop · Esc to cancel`
      : `Hold ${hotkey} while speaking · Double-tap for hands-free`;

    return (
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed bottom-[5.35rem] left-1/2 -translate-x-1/2 lg:left-[calc(50%+8rem)] z-30 max-w-lg px-4"
      >
        <div className="rounded-xl border border-zinc-300 dark:border-white/15 bg-white/95 dark:bg-[#18181B]/95 px-3.5 py-2 text-center text-xs font-medium text-zinc-800 dark:text-zinc-200 shadow-lg backdrop-blur-md whitespace-nowrap">
          {liveMessage}
        </div>
      </div>
    );
  }

  if (!activeTip) {
    return null;
  }

  const tipMap: Record<
    SmartTipId,
    { label: string; title: string; body: string; keycap: string; actionLabel?: string }
  > = {
    'try-hands-free': {
      label: 'Shortcut Tip',
      title: `Double-tap ${hotkey} for hands-free listening`,
      body: `Holding ${hotkey} often? Quickly tap ${hotkey} twice to lock the mic on without holding — tap once when done.`,
      keycap: `2× ${hotkey}`,
    },
    'try-hotkey': {
      label: 'Shortcut Tip',
      title: `Try holding ${hotkey} instead of clicking`,
      body: `Press and hold ${hotkey} anywhere in the studio to dictate faster without moving your mouse.`,
      keycap: `Hold ${hotkey}`,
    },
    'try-voice-commands': {
      label: 'Command Tip',
      title: 'Speak "comma" or "next line" on the fly',
      body: 'Speaking pauses stay inline. Say "next line", "new paragraph", or "comma" whenever you want punctuation or a break.',
      keycap: '"next line"',
    },
    'try-scratch-that': {
      label: 'Command Tip',
      title: 'Say "scratch that" to undo a phrase',
      body: 'No need to clear manually — say "scratch that" to remove your last phrase, or press Esc while recording.',
      keycap: '"scratch that"',
    },
    'try-floating-bar': {
      label: 'Workflow Tip',
      title: 'Move the bar or try Float Mode',
      body: 'Drag the ⋮⋮ handle on the bar anywhere on screen, or open Float Bar for a compact floating scratchpad.',
      keycap: 'Float Bar',
      actionLabel: 'Try Float Bar',
    },
  };

  const current = tipMap[activeTip];

  return (
    <div
      role="region"
      aria-label="Action-based shortcut suggestion"
      className="fixed bottom-[5.5rem] left-1/2 -translate-x-1/2 lg:left-[calc(50%+8rem)] z-30 w-[calc(100%-2rem)] max-w-md"
    >
      <div className="relative rounded-xl border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#141417] p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
              <Sparkles className="h-3 w-3 text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
              <span>{current.label}</span>
              <span aria-hidden="true">·</span>
              <kbd className="rounded border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#09090B] px-1.5 py-0.5 text-[11px] text-zinc-800 dark:text-zinc-200">
                {current.keycap}
              </kbd>
            </div>
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">
              {current.title}
            </p>
            <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              {current.body}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onDismissTip(activeTip)}
            aria-label="Dismiss suggestion"
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-end gap-2 pt-2.5 border-t border-zinc-100 dark:border-white/8">
          {current.actionLabel && onTryFloatingBar && (
            <button
              type="button"
              onClick={() => {
                onDismissTip(activeTip);
                onTryFloatingBar();
              }}
              className="rounded-lg border border-zinc-200 dark:border-white/15 bg-zinc-50 dark:bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226]"
            >
              {current.actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismissTip(activeTip)}
            className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white"
          >
            Got it
          </button>
        </div>

        {/* Caret pointing toward the Floating Dictation Bar */}
        <div
          aria-hidden="true"
          className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-3 w-3 rotate-45 border-r border-b border-zinc-200 dark:border-white/15 bg-white dark:bg-[#141417]"
        />
      </div>
    </div>
  );
};
