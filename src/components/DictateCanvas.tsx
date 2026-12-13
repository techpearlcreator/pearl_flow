import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Download,
  Eraser,
  Loader2,
  Mail,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import type { ActiveAppContext, WhisperStatus } from '../types/desktop';
import { DictionaryEntry, ToneMode, VoiceSnippet } from '../types/dictation';
import { countWords, formatLivePreview } from '../utils/formatter';

interface DictateCanvasProps {
  draftText: string;
  onDraftChange: (value: string) => void;
  toneMode: ToneMode;
  onToneChange: (tone: ToneMode) => void;
  removeFillers: boolean;
  onToggleFillers: () => void;
  dictionary: DictionaryEntry[];
  snippets: VoiceSnippet[];
  language?: string;
  isDesktop: boolean;
  isRecording: boolean;
  isProcessing: boolean;
  isHandsFreeLocked: boolean;
  isSupported: boolean;
  sessionRawText: string;
  interimText: string;
  activeApp: ActiveAppContext | null;
  whisperStatus: WhisperStatus;
  onInitWhisper: () => void;
  error: string | null;
  onClearError: () => void;
  copied: boolean;
  onCopy: () => void;
  onSaveToHistory: () => void;
  onClearDraft: () => void;
  onReformatDraft: () => void;
}

const TONES: Array<{
  id: ToneMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  hint: string;
}> = [
  {
    id: 'clean',
    label: 'Clean',
    icon: Sparkles,
    hint: 'Only breaks lines when you say "next line" or "new paragraph" · Say "comma", "period", or "scratch that"',
  },
  {
    id: 'email',
    label: 'Email',
    icon: Mail,
    hint: 'Formats greetings & sign-offs · Say "Hi Sarah comma next line..." and "Best regards Alex"',
  },
  {
    id: 'chat',
    label: 'Chat',
    icon: MessageSquare,
    hint: 'Concise messaging tone · Drops trailing periods on short replies · Supports "next line" & "comma"',
  },
  {
    id: 'code',
    label: 'Code',
    icon: Code2,
    hint: 'Try: "camel case user profile" · "snake case api key" · "arrow function" · "next line"',
  },
];

export const DictateCanvas: React.FC<DictateCanvasProps> = ({
  draftText,
  onDraftChange,
  toneMode,
  onToneChange,
  removeFillers,
  onToggleFillers,
  dictionary,
  snippets,
  language,
  isDesktop,
  isRecording,
  isProcessing,
  isHandsFreeLocked,
  isSupported,
  sessionRawText,
  interimText,
  activeApp,
  whisperStatus,
  onInitWhisper,
  error,
  onClearError,
  copied,
  onCopy,
  onSaveToHistory,
  onClearDraft,
  onReformatDraft,
}) => {
  const words = countWords(draftText);
  const chars = draftText.length;
  const activeToneMeta = TONES.find((t) => t.id === toneMode) ?? TONES[0];

  const liveFormattedCommitted = useMemo(() => {
    if (!sessionRawText.trim()) return '';
    return formatLivePreview(sessionRawText, {
      toneMode,
      removeFillers,
      language,
      dictionary,
      snippets,
    });
  }, [dictionary, language, removeFillers, sessionRawText, snippets, toneMode]);

  const liveFormattedInterim = useMemo(() => {
    if (!interimText.trim()) return '';
    return formatLivePreview(interimText, {
      toneMode,
      removeFillers,
      language,
      dictionary,
      snippets,
    });
  }, [dictionary, interimText, language, removeFillers, snippets, toneMode]);

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-36">
      {isDesktop && whisperStatus.state !== 'ready' && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] p-4 text-sm"
        >
          <div className="space-y-1 min-w-0 flex-1">
            <p className="font-medium text-zinc-900 dark:text-white flex items-center gap-2">
              {whisperStatus.state === 'downloading' || whisperStatus.state === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-500 shrink-0" />
              ) : (
                <Download className="h-4 w-4 text-zinc-500 shrink-0" />
              )}
              <span>
                {whisperStatus.state === 'downloading' || whisperStatus.state === 'loading'
                  ? whisperStatus.message
                  : 'Offline Whisper Speech Engine (100% Free, Local)'}
              </span>
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {whisperStatus.state === 'downloading'
                ? `Downloading local model once (${whisperStatus.progress}%) — works 100% offline afterwards.`
                : whisperStatus.state === 'error'
                ? whisperStatus.message
                : 'Download the local Whisper model once (~75 MB) to dictate offline into any desktop app with zero API cost.'}
            </p>
          </div>
          {whisperStatus.state !== 'downloading' && whisperStatus.state !== 'loading' && (
            <button
              type="button"
              onClick={onInitWhisper}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              {whisperStatus.isCached ? 'Load Offline Model' : 'Download Offline Model'}
            </button>
          )}
        </div>
      )}

      {!isSupported && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-[#111113] p-4 text-sm text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-zinc-900 dark:text-white">
              Live speech recognition is unavailable in this browser
            </p>
            <p className="text-zinc-600 dark:text-zinc-400">
              Open Pearlflow in Chrome, Edge, or Safari for native microphone dictation. You can still type or paste text below to test voice commands, tone formatting, dictionary rules, and snippets.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 rounded-xl border border-red-500/35 bg-red-50 dark:bg-[#111113] px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Tone formatting preset"
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-1"
          >
            {TONES.map((tone) => {
              const Icon = tone.icon;
              const active = toneMode === tone.id;
              return (
                <button
                  key={tone.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onToneChange(tone.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tone.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleFillers}
            aria-pressed={removeFillers}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
              removeFillers
                ? 'border-zinc-400 dark:border-white/25 bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-zinc-100'
                : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <span>Filler Cleanup: {removeFillers ? 'On' : 'Off'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReformatDraft}
            disabled={!draftText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B] hover:text-zinc-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            Reformat
          </button>
          <button
            type="button"
            onClick={onSaveToHistory}
            disabled={!draftText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B] hover:text-zinc-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Save
          </button>
          <button
            type="button"
            onClick={onClearDraft}
            disabled={!draftText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:bg-zinc-50 dark:hover:bg-[#18181B] hover:text-zinc-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
          <button
            type="button"
            onClick={onCopy}
            disabled={!draftText.trim()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Text
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Formatted Streaming Capture Strip */}
      {(isRecording || isProcessing) && (
        <div
          aria-live="polite"
          className="rounded-xl border border-zinc-400 dark:border-white/25 bg-white dark:bg-[#111113] p-4 space-y-2 shadow-sm"
        >
          <div className="flex items-center justify-between text-xs text-zinc-900 dark:text-zinc-100 font-medium">
            <span className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full animate-pulse shrink-0 ${
                  isProcessing ? 'bg-emerald-500' : 'bg-red-500'
                }`}
              />
              <span>Live Heard Stream</span>
              {activeApp && !activeApp.isPearlflow && (
                <span className="rounded bg-zinc-100 dark:bg-white/10 px-2 py-0.5 text-[11px] font-mono text-zinc-700 dark:text-zinc-200">
                  Target: {activeApp.appName}
                </span>
              )}
            </span>
            <span className="font-mono text-zinc-500 dark:text-zinc-400">
              {isProcessing
                ? 'Finalizing tail…'
                : isHandsFreeLocked
                ? 'Hands-Free Locked · Esc to cancel'
                : 'Listening · Release to finish'}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-zinc-900 dark:text-zinc-100 whitespace-pre-wrap min-h-[1.5rem] max-h-44 overflow-y-auto">
            {liveFormattedCommitted}
            {liveFormattedCommitted && liveFormattedInterim ? ' ' : ''}
            {liveFormattedInterim ? (
              <span className="text-zinc-500 dark:text-zinc-400">{liveFormattedInterim}</span>
            ) : !liveFormattedCommitted ? (
              <span className="text-zinc-400 dark:text-zinc-500">
                {isProcessing
                  ? 'Capturing last words…'
                  : 'Speak naturally — pauses stay on the same line until you say \u201Cnext line\u201D or \u201Cnew paragraph\u201D...'}
              </span>
            ) : null}
            {(liveFormattedCommitted || liveFormattedInterim) && (
              <span className="inline-block ml-1 h-3 w-1 rounded-full bg-emerald-500/80 animate-pulse align-middle" />
            )}
          </p>
        </div>
      )}

      {/* Main Dictation Editor */}
      <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] overflow-hidden shadow-xs dark:shadow-none">
        <textarea
          value={draftText}
          onChange={(e) => onDraftChange(e.target.value)}
          placeholder="Hold Right Alt to dictate, double-tap to lock hands-free, or click the mic capsule below. Say &ldquo;comma&rdquo; for commas or &ldquo;next line&rdquo; to move down a line."
          aria-label="Dictation transcript editor"
          className={`w-full min-h-[340px] resize-y bg-transparent p-6 text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none ${
            toneMode === 'code' ? 'font-mono text-sm' : 'font-sans'
          }`}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0D0D0F] px-6 py-3 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="truncate max-w-xl">{activeToneMeta.hint}</span>
          <div className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap shrink-0">
            <span>{words} words</span>
            <span aria-hidden="true">·</span>
            <span>{chars} chars</span>
          </div>
        </div>
      </div>
    </div>
  );
};
