import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, Mic, Pin, Search, Trash2 } from 'lucide-react';
import { HistoryEntry, ToneMode } from '../types/dictation';

interface HistoryViewProps {
  entries: HistoryEntry[];
  onCopyEntry: (entry: HistoryEntry) => void;
  onLoadEntry: (entry: HistoryEntry) => void;
  onTogglePin: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onStartDictating: () => void;
}

const TONE_LABELS: Record<ToneMode, string> = {
  clean: 'Clean',
  email: 'Email',
  chat: 'Chat',
  code: 'Code',
};

function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onCopyEntry,
  onLoadEntry,
  onTogglePin,
  onDeleteEntry,
  onClearAll,
  onStartDictating,
}) => {
  const [query, setQuery] = useState('');
  const [toneFilter, setToneFilter] = useState<'all' | ToneMode>('all');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((entry) => {
        if (toneFilter !== 'all' && entry.toneMode !== toneFilter) return false;
        if (pinnedOnly && !entry.isPinned) return false;
        if (
          q &&
          !entry.formattedText.toLowerCase().includes(q) &&
          !entry.rawText.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.createdAt - a.createdAt;
      });
  }, [entries, pinnedOnly, query, toneFilter]);

  const handleCopy = (entry: HistoryEntry) => {
    onCopyEntry(entry);
    setCopiedId(entry.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === entry.id ? null : prev));
    }, 1600);
  };

  if (entries.length === 0) {
    return (
      <div className="mx-auto max-w-3xl rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-12 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-800 dark:text-zinc-200">
          <Mic className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
            No dictations recorded yet
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
            Completed voice sessions are saved locally in your browser so you can search, copy, or reopen any transcript anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartDictating}
          className="inline-flex items-center gap-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-sm font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white"
        >
          Go to Dictate Studio
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-36">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search transcripts..."
            aria-label="Search dictation history"
            className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] py-2 pl-9 pr-3 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-1">
            {(['all', 'clean', 'email', 'chat', 'code'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setToneFilter(t)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  toneFilter === t
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {t === 'all' ? 'All' : TONE_LABELS[t]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPinnedOnly((p) => !p)}
            aria-pressed={pinnedOnly}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              pinnedOnly
                ? 'border-zinc-400 dark:border-white/25 bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-zinc-100'
                : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
            Pinned
          </button>

          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 transition-colors hover:border-red-400 dark:hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-300 whitespace-nowrap shrink-0"
          >
            Clear All
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No transcripts match your current search or filter.
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-white/10 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113]">
          {filtered.map((entry) => {
            const isCopied = copiedId === entry.id;
            return (
              <div
                key={entry.id}
                className="p-5 space-y-3 transition-colors hover:bg-zinc-50/80 dark:hover:bg-white/[0.02]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                    <span>{formatTimestamp(entry.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-sans text-zinc-900 dark:text-zinc-200 font-medium">
                      {TONE_LABELS[entry.toneMode]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.wordCount} words</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(entry.durationMs)}</span>
                    {entry.targetApp && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans rounded bg-zinc-100 dark:bg-white/10 px-1.5 py-0.5 text-[11px] text-zinc-700 dark:text-zinc-200">
                          → {entry.targetApp}
                        </span>
                      </>
                    )}
                    {entry.isPinned && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans text-amber-600 dark:text-amber-300">Pinned</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(entry)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isCopied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-zinc-100 dark:bg-[#18181B] text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-[#242429]'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadEntry(entry)}
                      title="Open in Dictate Studio"
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors hover:text-zinc-900 dark:hover:text-white whitespace-nowrap shrink-0"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePin(entry.id)}
                      aria-label={entry.isPinned ? 'Unpin entry' : 'Pin entry'}
                      className={`rounded-md p-1.5 transition-colors ${
                        entry.isPinned
                          ? 'text-amber-600 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/10'
                          : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/5 hover:text-zinc-700 dark:hover:text-zinc-200'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label="Delete entry"
                      className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <p
                  className={`text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap ${
                    entry.toneMode === 'code' ? 'font-mono text-xs' : ''
                  }`}
                >
                  {entry.formattedText}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
