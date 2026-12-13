import React, { useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  Headphones,
  Mic,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { NoteEntry, NoteSegment, NoteSpeaker } from '../types/dictation';
import { formatNoteElapsed, formatNoteMarkdown } from '../utils/noteSummarizer';

const SpeakerBadge: React.FC<{ speaker?: NoteSpeaker }> = ({ speaker }) => {
  if (!speaker) return null;
  const isYou = speaker === 'you';
  return (
    <span
      className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-mono font-medium shrink-0 ${
        isYou
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25'
          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25'
      }`}
    >
      {isYou ? 'You' : 'Other'}
    </span>
  );
};

interface NotesViewProps {
  notes: NoteEntry[];
  isDesktop: boolean;
  isNoteRecording: boolean;
  isProcessing: boolean;
  elapsedMs: number;
  liveSegments: NoteSegment[];
  liveSessionRawText: string;
  liveInterimText?: string;
  noteTitleDraft: string;
  audioSource: 'mic' | 'system-mic';
  language?: string;
  bilingualNotes?: boolean;
  onToggleBilingualNotes?: (enabled: boolean) => void;
  onChangeTitleDraft: (title: string) => void;
  onChangeAudioSource: (source: 'mic' | 'system-mic') => void;
  onStartNoteCapture: () => void;
  onStopNoteCapture: () => void;
  onDeleteNote: (id: string) => void;
  onCopyText: (text: string, label?: string) => void;
}

export const NotesView: React.FC<NotesViewProps> = ({
  notes,
  isDesktop,
  isNoteRecording,
  isProcessing,
  elapsedMs,
  liveSegments,
  liveSessionRawText,
  liveInterimText = '',
  noteTitleDraft,
  audioSource,
  language = 'en-US',
  bilingualNotes = false,
  onToggleBilingualNotes,
  onChangeTitleDraft,
  onChangeAudioSource,
  onStartNoteCapture,
  onStopNoteCapture,
  onDeleteNote,
  onCopyText,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakerFilter, setSpeakerFilter] = useState<'all' | NoteSpeaker>('all');

  const selectedNote = notes.find((n) => n.id === selectedId) ?? notes[0] ?? null;

  const handleCopyMarkdown = (note: NoteEntry) => {
    onCopyText(formatNoteMarkdown(note), 'Copied Markdown note');
    setCopiedId(note.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === note.id ? null : prev));
    }, 1600);
  };

  const handleDownloadMarkdown = (note: NoteEntry) => {
    const md = formatNoteMarkdown(note);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (note.title || 'pearlflow-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    a.download = `${safeName || 'pearlflow-note'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-32">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
            Offline Note Taker &amp; Meeting Capture
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Bot-free long-form notes with streaming clauses, local action items, and decisions — 100% on-device.
          </p>
        </div>
      </div>

      {/* Live Recorder Card */}
      <section className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 space-y-4 shadow-xs dark:shadow-none">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <input
            type="text"
            value={noteTitleDraft}
            onChange={(e) => onChangeTitleDraft(e.target.value)}
            placeholder="Session or meeting title (optional)…"
            aria-label="Note title"
            className="flex-1 min-w-[220px] rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3.5 py-2 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            {(language.toLowerCase().startsWith('ta') || bilingualNotes) && onToggleBilingualNotes && (
              <button
                type="button"
                disabled={isNoteRecording}
                onClick={() => onToggleBilingualNotes(!bilingualNotes)}
                aria-pressed={bilingualNotes}
                title="Save both clean English translation and original Tamil/Tanglish in Notes"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 ${
                  bilingualNotes
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <span>Bilingual: {bilingualNotes ? 'On' : 'Off'}</span>
              </button>
            )}
            {isDesktop && !isNoteRecording && (
              <div className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => onChangeAudioSource('mic')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    audioSource === 'mic'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>Mic</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeAudioSource('system-mic')}
                  title="Capture both meeting speaker audio and your mic without any meeting bot"
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                    audioSource === 'system-mic'
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  <Headphones className="h-3.5 w-3.5" />
                  <span>Mic + System</span>
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isProcessing && !isNoteRecording}
              onClick={isNoteRecording ? onStopNoteCapture : onStartNoteCapture}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isNoteRecording
                  ? 'bg-red-600 text-white hover:bg-red-500'
                  : 'bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-white'
              } disabled:opacity-50`}
            >
              {isNoteRecording ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop &amp; Summarize · {formatNoteElapsed(elapsedMs)}</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" />
                  <span>Start Note Capture</span>
                </>
              )}
            </button>
          </div>
        </div>

        {(isNoteRecording || liveSegments.length > 0 || isProcessing) && (
          <div className="rounded-xl border border-zinc-200/80 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-4 space-y-2 max-h-60 overflow-y-auto">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
              <span>
                {isNoteRecording
                  ? `LIVE STREAM · ${
                      audioSource === 'system-mic' ? 'MIC + SYSTEM AUDIO' : 'MICROPHONE'
                    }`
                  : 'FINALIZING NOTE SUMMARY…'}
              </span>
              <span>{liveSegments.length} clauses committed</span>
            </div>

            {liveSegments.map((seg) => (
              <div key={seg.id} className="flex items-start gap-2 text-xs leading-relaxed">
                <span className="font-mono text-[11px] text-zinc-400 shrink-0 pt-0.5">
                  [{seg.timeLabel}]
                </span>
                <SpeakerBadge speaker={seg.speaker} />
                <div className="space-y-0.5">
                  <p className="text-zinc-800 dark:text-zinc-200">{seg.text}</p>
                  {seg.originalText && seg.originalText !== seg.text && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Original: {seg.originalText}
                    </p>
                  )}
                </div>
              </div>
            ))}

            {(isNoteRecording || isProcessing) && (liveSessionRawText || liveInterimText) && (
              <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap">
                {liveSessionRawText && <span>{liveSessionRawText}</span>}
                {liveSessionRawText && liveInterimText ? ' ' : ''}
                {liveInterimText && (
                  <span className="italic text-zinc-500 dark:text-zinc-400">{liveInterimText}</span>
                )}
                <span className="inline-block ml-1 h-2.5 w-1 rounded-full bg-emerald-500/80 animate-pulse align-middle" />
              </p>
            )}
          </div>
        )}
      </section>

      {/* Saved Notes Master-Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 space-y-2.5">
          <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1">
            Saved Notes ({notes.length})
          </h3>

          {notes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-white/15 bg-white/60 dark:bg-[#111113]/60 p-6 text-center space-y-2">
              <FileText className="h-6 w-6 text-zinc-400 mx-auto" />
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                No captured notes yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Start Note Capture above to record a voice memo or bot-free meeting summary offline.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {notes.map((note) => {
                const active = selectedNote?.id === note.id;
                return (
                  <div
                    key={note.id}
                    onClick={() => setSelectedId(note.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(note.id);
                      }
                    }}
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-zinc-900 dark:border-white/30 bg-white dark:bg-[#18181B] shadow-xs'
                        : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] hover:border-zinc-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-zinc-900 dark:text-white line-clamp-1">
                        {note.title}
                      </p>
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                        {formatNoteElapsed(note.durationMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
                      {note.transcript}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400">
                      <span>{new Date(note.createdAt).toLocaleDateString()}</span>
                      <span>
                        {note.summary.actionItems.length} action
                        {note.summary.actionItems.length === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          {selectedNote && (
            <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                    {selectedNote.title}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {new Date(selectedNote.createdAt).toLocaleString()} ·{' '}
                    {formatNoteElapsed(selectedNote.durationMs)} ·{' '}
                    {selectedNote.audioSource === 'system-mic'
                      ? 'Mic + System Audio'
                      : 'Microphone'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyMarkdown(selectedNote)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#09090B] px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1E1E24]"
                  >
                    {copiedId === selectedNote.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedId === selectedNote.id ? 'Copied' : 'Copy MD'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadMarkdown(selectedNote)}
                    title="Export Markdown (.md)"
                    aria-label="Export Markdown"
                    className="rounded-lg border border-zinc-200 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#09090B] p-1.5 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#1E1E24]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteNote(selectedNote.id)}
                    title="Delete note"
                    aria-label="Delete note"
                    className="rounded-lg border border-zinc-200 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#09090B] p-1.5 text-zinc-500 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(selectedNote.summary.actionItems.length > 0 ||
                selectedNote.summary.decisions.length > 0 ||
                selectedNote.summary.keyPoints.length > 0) && (
                <div className="space-y-3 rounded-xl border border-zinc-200/80 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-white">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Offline Structured Summary</span>
                  </div>

                  {selectedNote.summary.actionItems.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Action Items
                      </p>
                      <ul className="space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                        {selectedNote.summary.actionItems.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckSquare className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedNote.summary.decisions.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-sky-700 dark:text-sky-400">
                        Decisions
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                        {selectedNote.summary.decisions.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedNote.summary.keyPoints.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Key Takeaways
                      </p>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-zinc-700 dark:text-zinc-300">
                        {selectedNote.summary.keyPoints.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {(() => {
                const youCount = selectedNote.segments.filter((s) => s.speaker === 'you').length;
                const otherCount = selectedNote.segments.filter((s) => s.speaker === 'other').length;
                const hasSpeakerTags = youCount > 0 || otherCount > 0;
                const visibleSegments =
                  speakerFilter === 'all' || !hasSpeakerTags
                    ? selectedNote.segments
                    : selectedNote.segments.filter((s) => s.speaker === speakerFilter);

                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Timestamped Transcript
                      </p>

                      {hasSpeakerTags && (
                        <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-0.5 text-[11px]">
                          {(
                            [
                              { id: 'all', label: `All (${selectedNote.segments.length})` },
                              { id: 'you', label: `You (${youCount})` },
                              { id: 'other', label: `Other (${otherCount})` },
                            ] as const
                          ).map((tab) => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setSpeakerFilter(tab.id)}
                              className={`rounded-md px-2 py-0.5 font-medium transition-colors ${
                                speakerFilter === tab.id
                                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {selectedNote.segments.length > 0 ? (
                      visibleSegments.length > 0 ? (
                        <div className="space-y-2">
                          {visibleSegments.map((seg) => (
                            <div key={seg.id} className="flex items-start gap-2 text-xs leading-relaxed">
                              <span className="font-mono text-[11px] text-zinc-400 shrink-0 pt-0.5">
                                [{seg.timeLabel}]
                              </span>
                              <SpeakerBadge speaker={seg.speaker} />
                              <div className="space-y-0.5">
                                <p className="text-zinc-800 dark:text-zinc-200">{seg.text}</p>
                                {seg.originalText && seg.originalText !== seg.text && (
                                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    Original: {seg.originalText}
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          No lines recorded for this speaker in this session.
                        </p>
                      )
                    ) : (
                      <p className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 whitespace-pre-wrap">
                        {selectedNote.transcript}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
