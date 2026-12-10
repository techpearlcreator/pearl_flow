import { DictionaryEntry, ToneMode, VoiceSnippet } from '../types/dictation';

export interface FormatOptions {
  toneMode: ToneMode;
  removeFillers: boolean;
  smartRewrite?: boolean;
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

const WEEKDAYS_OR_MONTHS =
  /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday|morning|afternoon|evening|tonight|january|february|march|april|may|june|july|august|september|october|november|december)$/i;

const NUMBER_WORD_RE =
  /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|\d+(?:[.:/]\d+)?)$/i;

function shouldReplaceSingleEntity(prevWord: string, nextWord: string): boolean {
  const cleanPrev = prevWord.replace(/[.,!?;:]+$/g, '');
  const cleanNext = nextWord.replace(/[.,!?;:]+$/g, '');
  if (!cleanPrev || !cleanNext) return false;
  if (WEEKDAYS_OR_MONTHS.test(cleanPrev) && WEEKDAYS_OR_MONTHS.test(cleanNext)) return true;
  if (NUMBER_WORD_RE.test(cleanPrev) && NUMBER_WORD_RE.test(cleanNext)) return true;
  if (/^[A-Z][a-z]+$/.test(cleanPrev) && /^[A-Z][a-z]+$/.test(cleanNext)) return true;
  return false;
}

/**
 * Offline self-correction and stutter cleanup:
 * - Resolves explicit spoken pivots across spaces, commas, or clause periods
 *   ("wait no", "wait, no", "no wait", "make that", "sorry no", "actually no", "i mean")
 * - Resolves compact entity swaps even when Whisper drops "wait"
 *   ("Tuesday no Thursday", "Tuesday. No, Thursday", "fifty, sorry, sixty")
 * - Collapses accidental single-word stutters ("I I think", "the the report")
 */
function applySmartSelfCorrections(text: string): string {
  let out = text;

  // 1. Explicit pivot phrases (including when Whisper puts a comma/period before or inside "wait, no")
  const pivotRegex =
    /(?:[.,!]\s*|,\s*|\s+)(?:wait[,\s]+no|no[,\s]+wait|make\s+that|sorry[,\s]+no|actually[,\s]+no|or\s+rather|sorry[,\s]+i\s+mean|i\s+mean|wait[,\s]+make\s+(?:that|it)|actually[,\s]+make\s+(?:that|it))(?:[.,!]\s*|,\s*|\s+)/i;

  let guard = 0;
  while (pivotRegex.test(out) && guard < 15) {
    guard += 1;
    const match = pivotRegex.exec(out);
    if (!match) break;

    const beforeRaw = out.slice(0, match.index).replace(/[.,!?;:]+$/, '').trimEnd();
    const afterRaw = out.slice(match.index + match[0].length).trimStart();
    if (!afterRaw) {
      out = beforeRaw;
      break;
    }

    const beforeWords = beforeRaw.split(/\s+/);
    const afterWords = afterRaw.split(/\s+/);
    const prevLast = beforeWords[beforeWords.length - 1]?.replace(/[.,!?;:]+$/, '') ?? '';
    const nextFirst = afterWords[0]?.replace(/[.,!?;:]+$/, '') ?? '';

    if (shouldReplaceSingleEntity(prevLast, nextFirst) && beforeWords.length >= 2) {
      const keptPrefix = beforeWords.slice(0, -1).join(' ');
      out = `${keptPrefix} ${afterRaw}`;
      continue;
    }

    const lastClauseBreak = Math.max(
      beforeRaw.lastIndexOf('.'),
      beforeRaw.lastIndexOf('!'),
      beforeRaw.lastIndexOf('?'),
      beforeRaw.lastIndexOf('\n')
    );
    const prefixBeforeClause =
      lastClauseBreak >= 0 ? beforeRaw.slice(0, lastClauseBreak + 1).trimEnd() : '';
    const activeClause =
      lastClauseBreak >= 0 ? beforeRaw.slice(lastClauseBreak + 1).trimStart() : beforeRaw;

    const clauseWords = activeClause.split(/\s+/);
    const restartIdx = clauseWords.findIndex(
      (w, idx) => idx > 0 && w.toLowerCase() === nextFirst.toLowerCase()
    );
    if (restartIdx >= 0 && afterWords.length >= 2) {
      const preserved = clauseWords.slice(0, restartIdx).join(' ');
      out = [prefixBeforeClause, preserved, afterRaw].filter(Boolean).join(' ');
      continue;
    }

    const fallbackComma = beforeRaw.lastIndexOf(',');
    const rollbackIdx = Math.max(lastClauseBreak, fallbackComma);
    if (rollbackIdx >= 0 && lastClauseBreak === rollbackIdx) {
      out = [beforeRaw.slice(0, rollbackIdx + 1).trimEnd(), afterRaw].filter(Boolean).join(' ');
    } else if (fallbackComma > lastClauseBreak) {
      out = [beforeRaw.slice(0, fallbackComma).trimEnd(), afterRaw].filter(Boolean).join(', ');
    } else {
      const keepLen = Math.max(0, beforeWords.length - 6);
      out = [beforeWords.slice(0, keepLen).join(' '), afterRaw].filter(Boolean).join(' ');
    }
  }

  // 2. Entity swaps with short pivots ("Tuesday no Thursday", "Tuesday. No, Thursday.", "fifty, sorry, sixty")
  out = out.replace(
    /\b([A-Za-z0-9]+(?:[:/.][A-Za-z0-9]+)?)(?:[.,]?\s+|\s+)(?:actually|sorry|no|instead)(?:[.,]?\s+|\s+)([A-Za-z0-9]+(?:[:/.][A-Za-z0-9]+)?)\b/gi,
    (full, prevW: string, nextW: string) =>
      shouldReplaceSingleEntity(prevW, nextW) ? nextW : full
  );

  // 3. Collapse unintentional spoken stutters ("I I think", "we we", "the the")
  out = out.replace(/\b(i|we|you|they|the|a|an|to|in|on|is|are|for|and|but)\s+\1\b/gi, '$1');

  return out.replace(/[ \t]{2,}/g, ' ').trim();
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

const NON_DOMAIN_HOSTS = new Set([
  'a',
  'an',
  'the',
  'this',
  'that',
  'one',
  'my',
  'your',
  'our',
  'with',
  'some',
  'big',
  'small',
  'red',
  'blue',
  'black',
  'white',
  'period',
  'full',
  'decimal',
]);

const KNOWN_TLDS_RE =
  /([a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)\s+dot\s+(co|com|org|net|edu|gov)\s+dot\s+(in|uk|au|us|ca)\b/gi;

const SINGLE_TLD_RE =
  /([a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)\s+dot\s+(com|in|org|net|dev|io|ai|app|co|me|info|tech|xyz|edu|gov)\b/gi;

const MISHEARD_DOT_IN_RE =
  /([a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?)\s+dot\s+(?:i\s+can|inn)(?!\s+(?:see|do|get|make|go|help|find|tell|show|take|use|give|work|be|have|read|write|check|open|close|fix|add|run|understand|say|hear|remember|confirm))\b/gi;

function normalizeSpokenDomains(text: string): string {
  let out = text.replace(KNOWN_TLDS_RE, (full, host: string, sld: string, tld: string) => {
    if (NON_DOMAIN_HOSTS.has(host.toLowerCase())) return full;
    return `${host.toLowerCase()}.${sld.toLowerCase()}.${tld.toLowerCase()}`;
  });

  out = out.replace(SINGLE_TLD_RE, (full, host: string, tld: string) => {
    if (NON_DOMAIN_HOSTS.has(host.toLowerCase())) return full;
    return `${host.toLowerCase()}.${tld.toLowerCase()}`;
  });

  out = out.replace(MISHEARD_DOT_IN_RE, (full, host: string) => {
    if (NON_DOMAIN_HOSTS.has(host.toLowerCase())) return full;
    return `${host.toLowerCase()}.in`;
  });

  // Spoken email handles ("alex at gmail.com" / "alex at the rate now.in")
  out = out.replace(
    /\b([a-z0-9._-]+)\s+(?:at\s+the\s+rate|at)\s+([a-z0-9-]+(?:\.[a-z]{2,})+)\b/gi,
    (_, user: string, domain: string) => `${user.toLowerCase()}@${domain.toLowerCase()}`
  );

  return out;
}

function toPhoneticSkeleton(raw: string): string {
  let s = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return '';
  // Normalize common Indian-English & Whisper consonant/digraph substitutions
  s = s
    .replace(/ph/g, 'f')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/zh/g, 'j')
    .replace(/(sh|ch)/g, 's')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'k')
    .replace(/[vw]/g, 'v')
    .replace(/z/g, 's')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/ee|ea|ie|ei/g, 'i')
    .replace(/oo|ou|au/g, 'u')
    .replace(/([a-z])\1+/g, '$1');

  const head = s[0];
  const tailConsonants = s.slice(1).replace(/[aeiou]/g, '');
  return `${head}${tailConsonants}`;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

function splitLeadingTrailingPunct(token: string): {
  lead: string;
  core: string;
  trail: string;
} {
  const match = /^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$/.exec(token);
  if (!match) return { lead: '', core: token, trail: '' };
  return { lead: match[1], core: match[2], trail: match[3] };
}

function applyDictionary(text: string, dictionary: DictionaryEntry[]): string {
  const active = dictionary
    .filter((d) => d.isEnabled && (d.spokenTerm.trim().length > 0 || d.replacement.trim().length > 0))
    .map((d) => ({
      ...d,
      spoken: (d.spokenTerm.trim() || d.replacement.trim()),
      target: d.replacement.trim(),
    }))
    .filter((d) => d.spoken.length > 0 && d.target.length > 0)
    .sort((a, b) => b.spoken.length - a.spoken.length);

  let out = text;
  // Pass 1: exact word-boundary replacements
  for (const entry of active) {
    const pattern = new RegExp(`\\b${escapeRegExp(entry.spoken)}\\b`, 'gi');
    out = out.replace(pattern, entry.target);
  }

  // Pass 2: fuzzy phonetic window matching for multi-syllable brands/proper nouns (>= 6 chars)
  const fuzzyTargets = active
    .flatMap((entry) => {
      const candidates = [entry.spoken, entry.target];
      return candidates
        .map((c) => {
          const compact = c.toLowerCase().replace(/[^a-z0-9]/g, '');
          const skeleton = toPhoneticSkeleton(c);
          const wordCount = c.trim().split(/\s+/).length;
          return { compact, skeleton, wordCount, replacement: entry.target };
        })
        .filter((item) => item.compact.length >= 6 && item.skeleton.length >= 5);
    });

  if (fuzzyTargets.length === 0) return out;

  const tokens = out.split(/\s+/);
  const replaced: string[] = [];
  let i = 0;

  while (i < tokens.length) {
    let bestMatch: {
      span: number;
      replacement: string;
      lead: string;
      trail: string;
      skelDist: number;
      lenDiff: number;
    } | null = null;

    for (const rule of fuzzyTargets) {
      const maxSpan = Math.min(tokens.length - i, rule.wordCount + 2);

      for (let span = 1; span <= maxSpan; span += 1) {
        const slice = tokens.slice(i, i + span);
        const firstParts = splitLeadingTrailingPunct(slice[0]);
        const lastParts = splitLeadingTrailingPunct(slice[span - 1]);
        const joinedCore = slice
          .map((t, idx) => {
            if (idx === 0) return firstParts.core;
            if (idx === span - 1) return lastParts.core;
            return t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
          })
          .join(' ');

        const candCompact = joinedCore.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (candCompact.length < 5) continue;

        const lenRatio =
          Math.min(candCompact.length, rule.compact.length) /
          Math.max(candCompact.length, rule.compact.length);
        if (lenRatio < 0.68) continue;

        const candSkel = toPhoneticSkeleton(joinedCore);
        if (!candSkel || candSkel[0] !== rule.skeleton[0]) continue;

        const maxDist = rule.skeleton.length >= 10 ? 2 : rule.skeleton.length >= 6 ? 1 : 0;
        const skelDist = levenshtein(candSkel, rule.skeleton);
        if (skelDist > maxDist) continue;

        const lenDiff = Math.abs(candCompact.length - rule.compact.length);
        const isBetter =
          !bestMatch ||
          skelDist < bestMatch.skelDist ||
          (skelDist === bestMatch.skelDist && lenDiff < bestMatch.lenDiff) ||
          (skelDist === bestMatch.skelDist && lenDiff === bestMatch.lenDiff && span > bestMatch.span);

        if (isBetter) {
          bestMatch = {
            span,
            replacement: rule.replacement,
            lead: firstParts.lead,
            trail: lastParts.trail,
            skelDist,
            lenDiff,
          };
        }
      }
    }

    if (bestMatch) {
      replaced.push(`${bestMatch.lead}${bestMatch.replacement}${bestMatch.trail}`);
      i += bestMatch.span;
    } else {
      replaced.push(tokens[i]);
      i += 1;
    }
  }

  return replaced.join(' ');
}

function applySpokenPunctuationAndCommands(text: string): string {
  return normalizeSpokenDomains(text)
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
    .replace(/([,!?;])(?=[^\s\n"'”)\d])/g, '$1 ')
    .replace(/(:)([^\s\n"'”)/\\0-9])/g, '$1 $2')
    .replace(/(\.)(?=[A-Z])/g, '$1 ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ');
}

function capitalizeSentences(text: string): string {
  const lines = text.split('\n');
  const formattedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    if (/^(?:https?:\/\/)?(?:[a-z0-9._-]+@)?[a-z0-9-]+(?:\.[a-z]{2,})+(?:\/\S*)?$/i.test(trimmed)) {
      return trimmed;
    }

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
  // Do not append a trailing dot when dictating a standalone URL or email address
  if (/^(?:[a-z0-9._-]+@)?[a-z0-9-]+(?:\.[a-z]{2,})+$/i.test(trimmed)) {
    return trimmed;
  }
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
  if (options.smartRewrite !== false) {
    working = applySmartSelfCorrections(working);
  }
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

  if (options.smartRewrite !== false) {
    working = applySmartSelfCorrections(working);
  }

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
