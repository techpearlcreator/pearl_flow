import React from 'react';
import { Mic, Repeat, X } from 'lucide-react';
import { CaptureMode, CustomHotkey, HotkeyOption } from '../types/dictation';
import { PearlflowLogo } from './PearlflowLogo';
import { formatHotkeyLabel } from './Sidebar';

interface ShortcutsGuideModalProps {
  open: boolean;
  onClose: () => void;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  onOpenSettings: () => void;
  onReplayTips: () => void;
}

const VOICE_COMMANDS = [
  { spoken: 'next line / move to next line', output: 'Moves text onto a new line' },
  { spoken: 'new paragraph / next paragraph', output: 'Adds a blank-line paragraph break' },
  { spoken: 'comma', output: 'Inserts ,' },
  { spoken: 'period / full stop', output: 'Inserts .' },
  { spoken: 'question mark', output: 'Inserts ?' },
  { spoken: 'exclamation mark', output: 'Inserts !' },
  { spoken: 'colon / semicolon', output: 'Inserts : or ;' },
  { spoken: 'bullet point', output: 'Starts a • bullet item' },
  { spoken: 'scratch that / undo last', output: 'Removes the last spoken phrase' },
];

export const ShortcutsGuideModal: React.FC<ShortcutsGuideModalProps> = ({
  open,
  onClose,
  hotkeyMode,
  customHotkey,
  captureMode,
  onOpenSettings,
  onReplayTips,
}) => {
  if (!open) return null;

  const activeKey = formatHotkeyLabel(hotkeyMode, customHotkey);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-guide-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] shadow-2xl">
        {/* Poster Banner Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-6 py-5">
          <div className="space-y-1.5">
            <PearlflowLogo size="md" />
            <h2
              id="shortcuts-guide-title"
              className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-white pt-1"
            >
              Shortcuts & Voice Commands Reference
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Instant hold &amp; double-tap dictation. Speaking pauses stay inline — only say &ldquo;next line&rdquo; when you want a break.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 transition-colors hover:bg-zinc-200/70 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Two-Column Visual Gesture Poster Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-white">
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Hold to Dictate
                </span>
                <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#18181B] px-2 py-0.5 font-mono text-[11px] text-zinc-900 dark:text-zinc-100">
                  Hold {activeKey}
                </kbd>
              </div>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                Press and hold while speaking a quick note or reply. Release the key to format and copy immediately.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-white">
                  <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                  Hands-Free Lock
                </span>
                <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#18181B] px-2 py-0.5 font-mono text-[11px] text-zinc-900 dark:text-zinc-100">
                  2× {activeKey}
                </kbd>
              </div>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                Double-tap quickly to stay recording hands-free for longer writing. Tap once to finish, or press <kbd className="font-mono text-zinc-800 dark:text-zinc-200">Esc</kbd> to cancel.
              </p>
            </div>
          </div>

          {/* Spoken Commands Poster Grid */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                Live Voice Commands
              </h3>
              <span className="text-zinc-500 dark:text-zinc-400">
                Mode: {captureMode === 'smart' ? 'Hold + 2×Tap' : captureMode === 'hold' ? 'Hold Only' : 'Toggle'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VOICE_COMMANDS.map((cmd) => (
                <div
                  key={cmd.spoken}
                  className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                    “{cmd.spoken}”
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400 text-right">
                    {cmd.output}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-zinc-200 dark:border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="rounded-lg border border-zinc-200 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226]"
              >
                Change Shortcut
              </button>
              <button
                type="button"
                onClick={() => {
                  onReplayTips();
                  onClose();
                }}
                className="rounded-lg border border-zinc-200 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#18181B] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226]"
              >
                Reset Smart Tips
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-5 py-2 text-xs font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
