import { DictionaryEntry, ToneMode, VoiceSnippet } from '../types/dictation';

export interface FormatOptions {
  toneMode: ToneMode;
  removeFillers: boolean;
  dictionary: DictionaryEntry[];
  snippets: VoiceSnippet[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyScratchCommands(text: string): string {
  let out = text;
  const scratchRegex = /\b(scratch that|undo last)\b[,.!?]?/i;

  let guard = 0;
  while (scratchRegex.test(out) && guard < 20) {
    guard += 1;
    const match = scratchRegex.exec(out);
    if (!match) break;

    const before = out.slice(0, match.index).replace(/[ \t]+$/, '');
    const after = out.slice(match.index + match[0].length).replace(/^[ \t]+/, '');

    // Roll back to the last sentence boundary, newline, or comma
    const lastBreak = Math.max(
      before.lastIndexOf('\n'),
      before.lastIndexOf('.'),
      before.lastIndexOf('!'),
      before.lastIndexOf('?')
    );

    let trimmedBefore = '';
    if (lastBreak >= 0) {
      trimmedBefore = before.slice(0, lastBreak + 1);
    } else {
      const lastComma = before.lastIndexOf(',');
      if (lastComma >= 0) {
        trimmedBefore = before.slice(0, lastComma);
      }
    }

    out = [trimmedBefore.trimEnd(), after.trimStart()].filter(Boolean).join(' ');
  }

  return out;
}

function stripFillers(text: string): string {
  let out = text;
  out = out.replace(/\b(um+|uh+|uhm+|er+|erm+|ah+)\b[ \t,]*/gi, ' ');
  out = out.replace(/(?:^|,[ \t]*|[ \t]+)(you know|i mean)(?:[ \t]*,|[ \t]+|$)/gi, ' ');
  out = out.replace(/,[ \t]*like[ \t]*,/gi, ', ');
  out = out.replace(/^(like|so|actually|basically),?[ \t]+/i, '');
  out = out.replace(/[ \t]{2,}/g, ' ').trim();
  return out;
}

function applySnippets(text: string, snippets: VoiceSnippet[]): string {
  const active = snippets
    .filter((s) => s.isEnabled && s.triggerPhrase.trim().length > 0)
    .sort((a, b) => b.triggerPhrase.length - a.triggerPhrase.length);

  let out = text;
  for (const snippet of active) {
    const pattern = new RegExp(`\\b${escapeRegExp(snippet.triggerPhrase.trim())}\\b`, 'gi');
    out = out.replace(pattern, snippet.expansionText);
  }
  return out;
}

function applyDictionary(text: string, dictionary: DictionaryEntry[]): string {
  const active = dictionary
    .filter((d) => d.isEnabled && d.spokenTerm.trim().length > 0)
    .sort((a, b) => b.spokenTerm.length - a.spokenTerm.length);

  let out = text;
  for (const entry of active) {
    const term = entry.spokenTerm.trim();
    const pattern = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'gi');
    out = out.replace(pattern, entry.replacement);
  }
  return out;
}

function applySpokenPunctuationAndCommands(text: string): string {
  return text
    .replace(/[ \t]*\b(move to next paragraph|next paragraph|new paragraph)\b[ \t]*/gi, '\n\n')
    .replace(/[ \t]*\b(move to next line|next line|new line)\b[ \t]*/gi, '\n')
    .replace(/[ \t]*\b(bullet point|new bullet)\b[ \t]*/gi, '\n• ')
    .replace(/[ \t]+\b(period|full stop)\b/gi, '.')
    .replace(/[ \t]*\bcomma\b[ \t]*/gi, ', ')
    .replace(/[ \t]+\bquestion mark\b/gi, '?')
    .replace(/[ \t]+\bexclamation (point|mark)\b/gi, '!')
    .replace(/[ \t]+\bsemicolon\b/gi, ';')
    .replace(/[ \t]+\bcolon\b/gi, ':')
    .replace(/[ \t]+\b(dash|hyphen)\b[ \t]+/gi, ' — ')
    .replace(/\bopen quote\b[ \t]*/gi, '"')
    .replace(/[ \t]*\bclose quote\b/gi, '"')
    .replace(/\bopen paren\b[ \t]*/gi, '(')
    .replace(/[ \t]*\bclose paren\b/gi, ')')
    .replace(/[ \t]+([.,!?;:])/g, '$1')
    .replace(/([.,!?;:])(?=[^\s\n"'”)])/g, '$1 ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ');
}

function capitalizeSentences(text: string): string {
  const lines = text.split('\n');
  const formattedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';

    // Capitalize first letter after optional bullet prefix
    let result = trimmed.replace(/^(•\s*)?([a-z])/, (_, bullet: string | undefined, c: string) => {
      return `${bullet ?? ''}${c.toUpperCase()}`;
    });
    result = result.replace(
      /([.!?]\s+)([a-z])/g,
      (_, punct: string, c: string) => `${punct}${c.toUpperCase()}`
    );
    result = result.replace(/\bi\b/g, 'I');
    result = result.replace(/\bi'm\b/gi, "I'm");
    result = result.replace(/\bi've\b/gi, "I've");
    result = result.replace(/\bi'll\b/gi, "I'll");
    result = result.replace(/\bi'd\b/gi, "I'd");
    return result;
  });

  return formattedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function ensureTerminalPunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/[.!?…,:;"]$/.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

function formatAsEmail(text: string): string {
  let out = capitalizeSentences(applySpokenPunctuationAndCommands(text));
  if (!out) return '';

  out = out.replace(
    /^(Hi|Hello|Hey|Dear)\s+([A-Z][a-zA-Z0-9_-]*(?:\s+[A-Z][a-zA-Z0-9_-]*)?)[,.]?\s+/i,
    (_, greet: string, name: string) =>
      `${greet[0].toUpperCase()}${greet.slice(1).toLowerCase()} ${name},\n\n`
  );

  out = out.replace(
    /[,.]?\s+(Best regards|Kind regards|Warm regards|Thanks|Thank you|Cheers|Sincerely)[,.]?\s*([A-Z][a-zA-Z]+)?$/i,
    (_, closing: string, sender?: string) => {
      const normalizedClosing = `${closing[0].toUpperCase()}${closing.slice(1).toLowerCase()}`;
      return sender ? `\n\n${normalizedClosing},\n${sender}` : `\n\n${normalizedClosing},`;
    }
  );

  if (!/[.!?,]$/.test(out)) {
    out = `${out}.`;
  }
  return out;
}

function formatAsChat(text: string): string {
  let out = capitalizeSentences(applySpokenPunctuationAndCommands(text));
  if (!out) return '';

  const sentenceCount = (out.match(/[.!?]+/g) || []).length;
  if (sentenceCount <= 1 && out.endsWith('.') && out.length < 140 && !out.includes('\n')) {
    out = out.slice(0, -1);
  }
  return out;
}

function toCamelCase(words: string): string {
  const parts = words.trim().split(/\s+/).filter(Boolean);
  return parts
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join('');
}

function toPascalCase(words: string): string {
  return words
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    .join('');
}

function toSnakeCase(words: string): string {
  return words
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase())
    .join('_');
}

function toKebabCase(words: string): string {
  return words
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase())
    .join('-');
}

function toConstantCase(words: string): string {
  return words
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toUpperCase())
    .join('_');
}

function formatAsCode(text: string): string {
  let out = text.trim();
  if (!out) return '';

  out = out.replace(
    /\bcamel case\s+([a-z0-9]+(?:\s+[a-z0-9]+){0,3})/gi,
    (_, words: string) => toCamelCase(words)
  );
  out = out.replace(
    /\bpascal case\s+([a-z0-9]+(?:\s+[a-z0-9]+){0,3})/gi,
    (_, words: string) => toPascalCase(words)
  );
  out = out.replace(
    /\bsnake case\s+([a-z0-9]+(?:\s+[a-z0-9]+){0,3})/gi,
    (_, words: string) => toSnakeCase(words)
  );
  out = out.replace(
    /\bkebab case\s+([a-z0-9]+(?:\s+[a-z0-9]+){0,3})/gi,
    (_, words: string) => toKebabCase(words)
  );
  out = out.replace(
    /\bconstant case\s+([a-z0-9]+(?:\s+[a-z0-9]+){0,3})/gi,
    (_, words: string) => toConstantCase(words)
  );

  const codeTokens: Array<[RegExp, string]> = [
    [/[ \t]*\b(move to next line|next line|new line)\b[ \t]*/gi, '\n'],
    [/[ \t]*\b(new paragraph|next paragraph)\b[ \t]*/gi, '\n\n'],
    [/[ \t]*\bcomma\b[ \t]*/gi, ', '],
    [/[ \t]*\bopen paren\b[ \t]*/gi, '('],
    [/[ \t]*\bclose paren\b[ \t]*/gi, ')'],
    [/[ \t]*\bopen brace\b[ \t]*/gi, ' {'],
    [/[ \t]*\bclose brace\b[ \t]*/gi, '}'],
    [/[ \t]*\bopen bracket\b[ \t]*/gi, '['],
    [/[ \t]*\bclose bracket\b[ \t]*/gi, ']'],
    [/[ \t]*\b(fat arrow|arrow function)\b[ \t]*/gi, ' => '],
    [/[ \t]*\btriple equals\b[ \t]*/gi, ' === '],
    [/[ \t]*\bdouble equals\b[ \t]*/gi, ' == '],
    [/[ \t]*\bnot equals\b[ \t]*/gi, ' !== '],
    [/[ \t]*\bequals\b[ \t]*/gi, ' = '],
    [/[ \t]*\bsemicolon\b[ \t]*/gi, ';'],
    [/[ \t]*\bcolon\b[ \t]*/gi, ': '],
    [/[ \t]*\bdot\b[ \t]*/gi, '.'],
    [/[ \t]*\bbacktick\b[ \t]*/gi, '`'],
    [/[ \t]*\bdouble quote\b[ \t]*/gi, '"'],
    [/[ \t]*\bsingle quote\b[ \t]*/gi, "'"],
  ];

  for (const [pattern, replacement] of codeTokens) {
    out = out.replace(pattern, replacement);
  }

  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

export function formatLivePreview(rawText: string, options: FormatOptions): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  let working = applyScratchCommands(trimmed);
  if (options.removeFillers) {
    working = stripFillers(working);
  }
  working = applySnippets(working, options.snippets);
  working = applyDictionary(working, options.dictionary);

  if (options.toneMode === 'code') {
    return formatAsCode(working);
  }

  return capitalizeSentences(applySpokenPunctuationAndCommands(working));
}

export function formatDictationText(rawText: string, options: FormatOptions): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  let working = applyScratchCommands(trimmed);

  if (options.removeFillers) {
    working = stripFillers(working);
  }

  working = applySnippets(working, options.snippets);
  working = applyDictionary(working, options.dictionary);

  switch (options.toneMode) {
    case 'email':
      return formatAsEmail(working);
    case 'chat':
      return formatAsChat(working);
    case 'code':
      return formatAsCode(working);
    case 'clean':
    default: {
      const punctuated = capitalizeSentences(applySpokenPunctuationAndCommands(working));
      return ensureTerminalPunctuation(punctuated);
    }
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
