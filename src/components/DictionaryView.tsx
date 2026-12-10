import React, { useState } from 'react';
import { BookOpen, Plus, Trash2 } from 'lucide-react';
import { DictionaryEntry } from '../types/dictation';

interface DictionaryViewProps {
  entries: DictionaryEntry[];
  onAddEntry: (spokenTerm: string, replacement: string) => void;
  onToggleEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onLoadStarters: () => void;
}

export const DictionaryView: React.FC<DictionaryViewProps> = ({
  entries,
  onAddEntry,
  onToggleEntry,
  onDeleteEntry,
  onLoadStarters,
}) => {
  const [spokenTerm, setSpokenTerm] = useState('');
  const [replacement, setReplacement] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = replacement.trim();
    if (!target) return;
    const trigger = spokenTerm.trim() || target;
    onAddEntry(trigger, target);
    setSpokenTerm('');
    setReplacement('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-36">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Custom Dictionary</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Correct misheard brand names, domains, or technical terms automatically using exact + phonetic matching.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-4"
      >
        <div>
          <label htmlFor="dict-spoken" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            When Speech Recognizes (optional)
          </label>
          <input
            id="dict-spoken"
            type="text"
            value={spokenTerm}
            onChange={(e) => setSpokenTerm(e.target.value)}
            placeholder="Optional — auto-matches similar sounds"
            className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="dict-replace" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            Replace With
          </label>
          <input
            id="dict-replace"
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            placeholder="e.g. shunmugasteel or PostgreSQL"
            className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
          />
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={!replacement.trim()}
            className="w-full md:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-sm font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Rule
          </button>
        </div>
      </form>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-10 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-800 dark:text-zinc-200">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-900 dark:text-white">No custom dictionary rules yet</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
              Add your own team names and acronyms above, or load starter engineering terms to get started quickly.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadStarters}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226]"
          >
            Load Starter Presets
          </button>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-white/10 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113]">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-4 px-5 py-3.5"
            >
              <div className="flex flex-wrap items-center gap-2.5 text-sm min-w-0">
                <span className={entry.isEnabled ? 'text-zinc-600 dark:text-zinc-400' : 'text-zinc-400 dark:text-zinc-500 line-through'}>
                  {entry.spokenTerm}
                </span>
                <span className="text-zinc-400 dark:text-zinc-600" aria-hidden="true">
                  →
                </span>
                <span
                  className={`font-medium ${
                    entry.isEnabled ? 'text-zinc-900 dark:text-white' : 'text-zinc-400 dark:text-zinc-500 line-through'
                  }`}
                >
                  {entry.replacement}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleEntry(entry.id)}
                  aria-pressed={entry.isEnabled}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    entry.isEnabled
                      ? 'border-zinc-400 dark:border-white/25 bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {entry.isEnabled ? 'Active' : 'Paused'}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteEntry(entry.id)}
                  aria-label={`Delete rule ${entry.spokenTerm}`}
                  className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
