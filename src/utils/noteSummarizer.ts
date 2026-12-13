import type { NoteEntry, NoteSummary } from '../types/dictation';

const ACTION_RE =
  /\b(todo|to-do|action item|need to|have to|must|should|will\s+(?:send|share|check|update|fix|deploy|create|review|prepare|follow)|follow\s*up|by\s+(?:tomorrow|today|monday|tuesday|wednesday|thursday|friday|next week)|deadline|assign|remember to|make sure)\b/i;

const DECISION_RE =
  /\b(decided|agreed|approved|confirmed|we['’]?ll go with|go ahead with|ship it|finalized|settled on|conclusion|plan is to|locked in)\b/i;

export function formatNoteElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function deriveNoteTitle(transcript: string, fallbackDate = Date.now()): string {
  const cleaned = transcript.trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return `Note · ${new Date(fallbackDate).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  }
  const firstSentence = cleaned.split(/[.!?\n]/)[0]?.trim() || cleaned;
  const words = firstSentence.split(/\s+/).slice(0, 7);
  const title = words.join(' ');
  return firstSentence.length > title.length ? `${title}…` : title;
}

export function summarizeTranscriptLocally(transcript: string): NoteSummary {
  const sentences = transcript
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  const actionItems: string[] = [];
  const decisions: string[] = [];
  const keyPoints: string[] = [];
  const seen = new Set<string>();

  for (const sentence of sentences) {
    const key = sentence.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    if (ACTION_RE.test(sentence)) {
      actionItems.push(sentence);
    } else if (DECISION_RE.test(sentence)) {
      decisions.push(sentence);
    } else if (sentence.length >= 20 && keyPoints.length < 6) {
      keyPoints.push(sentence);
    }
  }

  return {
    keyPoints: keyPoints.slice(0, 6),
    actionItems: actionItems.slice(0, 8),
    decisions: decisions.slice(0, 6),
  };
}

export function formatNoteMarkdown(note: NoteEntry): string {
  const lines: string[] = [
    `# ${note.title}`,
    `_${new Date(note.createdAt).toLocaleString()} · ${formatNoteElapsed(note.durationMs)} · ${
      note.audioSource === 'system-mic' ? 'Mic + System Audio' : 'Microphone'
    }_`,
    '',
  ];

  if (note.summary.actionItems.length > 0) {
    lines.push('## Action Items');
    for (const item of note.summary.actionItems) {
      lines.push(`- [ ] ${item}`);
    }
    lines.push('');
  }

  if (note.summary.decisions.length > 0) {
    lines.push('## Decisions');
    for (const item of note.summary.decisions) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  if (note.summary.keyPoints.length > 0) {
    lines.push('## Key Takeaways');
    for (const item of note.summary.keyPoints) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  lines.push('## Transcript');
  if (note.segments.length > 0) {
    for (const seg of note.segments) {
      const speakerPrefix =
        seg.speaker === 'you' ? 'You: ' : seg.speaker === 'other' ? 'Other: ' : '';
      lines.push(`- **[${seg.timeLabel}]** ${speakerPrefix}${seg.text}`);
      if (seg.originalText && seg.originalText.trim() && seg.originalText.trim() !== seg.text.trim()) {
        lines.push(`  - _Original:_ ${seg.originalText.trim()}`);
      }
    }
  } else {
    lines.push(note.transcript);
  }

  return lines.join('\n');
}
