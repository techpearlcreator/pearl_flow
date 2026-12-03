import React, { useState } from 'react';
import { FileText, Plus, Trash2 } from 'lucide-react';
import { VoiceSnippet } from '../types/dictation';

interface SnippetsViewProps {
  snippets: VoiceSnippet[];
  onAddSnippet: (triggerPhrase: string, expansionText: string) => void;
  onToggleSnippet: (id: string) => void;
  onDeleteSnippet: (id: string) => void;
  onLoadStarters: () => void;
}

export const SnippetsView: React.FC<SnippetsViewProps> = ({
  snippets,
  onAddSnippet,
  onToggleSnippet,
  onDeleteSnippet,
  onLoadStarters,
}) => {
  const [triggerPhrase, setTriggerPhrase] = useState('');
  const [expansionText, setExpansionText] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!triggerPhrase.trim() || !expansionText.trim()) return;
    onAddSnippet(triggerPhrase.trim(), expansionText.trim());
    setTriggerPhrase('');
    setExpansionText('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-36">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Voice Snippets</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Speak a short trigger phrase to automatically insert links, signatures, or reusable blocks of text.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-4"
      >
        <div>
          <label htmlFor="snippet-trigger" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            Spoken Trigger Phrase
          </label>
          <input
            id="snippet-trigger"
            type="text"
            value={triggerPhrase}
            onChange={(e) => setTriggerPhrase(e.target.value)}
            placeholder="e.g. insert sign off"
            className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="snippet-expansion" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
            Expanded Output Text
          </label>
          <textarea
            id="snippet-expansion"
            rows={3}
            value={expansionText}
            onChange={(e) => setExpansionText(e.target.value)}
            placeholder="Text to insert whenever you speak the trigger phrase..."
            className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!triggerPhrase.trim() || !expansionText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-4 py-2 text-sm font-semibold text-white dark:text-zinc-950 transition-colors hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Snippet
          </button>
        </div>
      </form>

      {snippets.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-10 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-800 dark:text-zinc-200">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-zinc-900 dark:text-white">No voice snippets configured</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-md mx-auto">
              Create your own spoken shortcuts above, or load starter snippets to try out instant expansions.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadStarters}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226]"
          >
            Load Starter Snippets
          </button>
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 dark:divide-white/10 rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113]">
          {snippets.map((snippet) => (
            <div key={snippet.id} className="p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <span
                  className={`font-mono text-xs font-medium ${
                    snippet.isEnabled
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-400 dark:text-zinc-500 line-through'
                  }`}
                >
                  “{snippet.triggerPhrase}”
                </span>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleSnippet(snippet.id)}
                    aria-pressed={snippet.isEnabled}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      snippet.isEnabled
                        ? 'border-zinc-400 dark:border-white/25 bg-zinc-100 dark:bg-white/10 text-zinc-900 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {snippet.isEnabled ? 'Active' : 'Paused'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSnippet(snippet.id)}
                    aria-label={`Delete snippet ${snippet.triggerPhrase}`}
                    className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap rounded-lg border border-zinc-200 dark:border-white/8 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2.5">
                {snippet.expansionText}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
