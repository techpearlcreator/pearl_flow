import React from 'react';
import { Check, Copy, Eraser, Mail, MessageSquare, Minimize2, Sparkles } from 'lucide-react';
import { CaptureMode, CustomHotkey, HotkeyOption, ToneMode } from '../types/dictation';
import { countWords } from '../utils/formatter';
import { formatHotkeyLabel } from './Sidebar';

interface FloatingSandboxViewProps {
  draftText: string;
  onDraftChange: (value: string) => void;
  activeTone: ToneMode;
  onToneChange: (tone: ToneMode) => void;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  isRecording: boolean;
  isProcessing?: boolean;
  isHandsFreeLocked: boolean;
  livePreviewText: string;
  committedPreviewText?: string;
  interimPreviewText?: string;
  copied: boolean;
  onCopy: () => void;
  onClear: () => void;
  onExitFloatingMode: () => void;
}

const CONTEXT_TARGETS: Array<{
  id: ToneMode;
  label: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'clean',
    label: 'Quick Note',
    placeholder:
      'Hold Right Alt (or double-tap for hands-free) and speak naturally. Drag the compact 3-icon Pearlflow capsule anywhere on screen...',
    icon: Sparkles,
  },
  {
    id: 'email',
    label: 'Email Draft',
    placeholder:
      'Try saying: "Hi Sarah comma next line thanks for sending the update period Best regards Alex"',
    icon: Mail,
  },
  {
    id: 'chat',
    label: 'Team Chat',
    placeholder:
      'Try saying: "Sounds good comma let us ship this after lunch next line see you at two"',
    icon: MessageSquare,
  },
];

export const FloatingSandboxView: React.FC<FloatingSandboxViewProps> = ({
  draftText,
  onDraftChange,
  activeTone,
  onToneChange,
  hotkeyMode,
  customHotkey,
  captureMode,
  isRecording,
  isProcessing = false,
  isHandsFreeLocked,
  livePreviewText,
  committedPreviewText,
  interimPreviewText,
  copied,
  onCopy,
  onClear,
  onExitFloatingMode,
}) => {
  const hotkey = formatHotkeyLabel(hotkeyMode, customHotkey);
  const currentTarget =
    CONTEXT_TARGETS.find((item) => item.id === activeTone) ?? CONTEXT_TARGETS[0];
  const words = countWords(draftText);

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-40 pt-2">
      {/* Minimal Context Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-zinc-900 dark:text-white">
            Floating Bar Playground
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Drag the bar anywhere with <span className="font-mono text-zinc-700 dark:text-zinc-300">⋮⋮</span> and dictate right into this scratchpad.
          </p>
        </div>

        <button
          type="button"
          onClick={onExitFloatingMode}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-[#222226] whitespace-nowrap shrink-0"
        >
          <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Studio</span>
        </button>
      </div>

      {/* Simulated App Window Target */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-white/10 bg-zinc-50/70 dark:bg-[#0D0D10] px-4 py-3">
          {/* App Context Tabs */}
          <div className="flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#09090B] p-1">
            {CONTEXT_TARGETS.map((target) => {
              const Icon = target.icon;
              const isActive = activeTone === target.id;
              return (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => onToneChange(target.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{target.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
              {words} {words === 1 ? 'word' : 'words'}
            </span>

            {draftText.trim() && (
              <>
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white"
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clear</span>
                </button>

                <button
                  type="button"
                  onClick={onCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Dictation Strip */}
        {(isRecording || isProcessing) && (
          <div className="border-b border-zinc-200 dark:border-white/10 bg-zinc-100/70 dark:bg-[#18181B] px-4 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
              <span>
                {isProcessing
                  ? 'FINALIZING HEARD WORDS'
                  : isHandsFreeLocked
                  ? 'HANDS-FREE LOCKED'
                  : 'LISTENING'}
              </span>
              <span className="text-zinc-500 dark:text-zinc-400">
                {isProcessing
                  ? 'Streaming final tail…'
                  : captureMode === 'toggle'
                  ? `Tap ${hotkey} to insert`
                  : `Release ${hotkey} or tap Stop`}
              </span>
            </div>
            <p className="mt-1 text-sm text-zinc-800 dark:text-zinc-100 min-h-[1.25rem] max-h-32 overflow-y-auto whitespace-pre-wrap">
              {committedPreviewText || interimPreviewText ? (
                <>
                  {committedPreviewText && <span>{committedPreviewText}</span>}
                  {committedPreviewText && interimPreviewText ? ' ' : ''}
                  {interimPreviewText && (
                    <span className="text-zinc-500 dark:text-zinc-400">{interimPreviewText}</span>
                  )}
                </>
              ) : (
                livePreviewText || (isProcessing ? 'Capturing last words…' : 'Speak now...')
              )}
            </p>
          </div>
        )}

        <textarea
          value={draftText}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder={currentTarget.placeholder}
          rows={10}
          aria-label="Floating mode scratchpad"
          className="w-full resize-none bg-transparent p-5 text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none"
        />
      </div>

      {/* 3-Step Floating Bar Guide Strip */}
      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-3.5">
          <p className="font-medium text-zinc-900 dark:text-white">1. Drag anywhere</p>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            Grab the <span className="font-mono text-zinc-700 dark:text-zinc-300">⋮⋮</span> handle on the left of the bar to place it wherever you want.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-3.5">
          <p className="font-medium text-zinc-900 dark:text-white">2. Hold or 2× tap {hotkey}</p>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            Watch live words appear in the floating speech bubble above the bar as you talk.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-3.5">
          <p className="font-medium text-zinc-900 dark:text-white">3. Pop out over apps</p>
          <p className="mt-1 text-zinc-500 dark:text-zinc-400">
            In a standalone browser tab or installed PWA, click the Pop Out button to float over other windows.
          </p>
        </div>
      </div>
    </div>
  );
};
