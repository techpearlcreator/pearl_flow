import { DictionaryEntry, ToneMode, VoiceSnippet } from '../types/dictation';

export interface FormatOptions {
  toneMode: ToneMode;
  removeFillers: boolean;
  smartRewrite?: boolean;
  language?: string;
  tanglishMode?: boolean;
  dictionary: DictionaryEntry[];
  snippets: VoiceSnippet[];
}

const DEFAULT_HOTWORDS = [
  'Pearlflow',
  'admin',
  'FastAPI',
  'Postman',
  'SQLite',
  'Nginx',
  'Docker',
  'JWT',
  'PostgreSQL',
  'TypeScript',
  'Next.js',
  'GitHub',
  'endpoint',
  'staging',
  'production',
];

const BUILTIN_TECH_RULES: Array<[RegExp, string]> = [
  [/\bfast[\s-]*api\b/gi, 'FastAPI'],
  [/\bpostman\b/gi, 'Postman'],
  [/\b(?:sq[\s-]*lite|sequel[\s-]*lite|sqlite)\b/gi, 'SQLite'],
  [/\b(?:nginx|n[\s-]*jinx|engine[\s-]*x)\b/gi, 'Nginx'],
  [/\bdocker\b/gi, 'Docker'],
  [/\bjwt\b/gi, 'JWT'],
];

const WEEKDAYS_OR_MONTHS =
  /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|yesterday|morning|afternoon|evening|tonight|january|february|march|april|may|june|july|august|september|october|november|december)$/i;

const NUMBER_WORD_RE =
  /^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|\d+(?:[.:/]\d+)?)$/i;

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

const URL_OR_EMAIL_LINE_RE =
  /^(?:https?:\/\/)?(?:[a-z0-9._-]+@)?[a-z0-9-]+(?:\.[a-z]{2,})+(?:\/\S*)?$/i;

const IDENTIFIER_OR_SYMBOL_TOKEN_RE = /^[^\s]*[_/\\~@#$^*|][^\s]*$/;

const COMMON_FILE_EXTENSIONS =
  'js|jsx|ts|tsx|py|go|rs|java|cpp|c|h|cs|rb|php|html|css|scss|json|yaml|yml|toml|xml|md|txt|csv|sql|sh|bat|ps1|exe|dll|env|log|lock|svg|png|jpg|webp|pdf|zip';

const FILE_EXTENSION_DOT_RE = new RegExp(
  `\\b([a-z0-9_-]+)\\s+(?:dot|period)\\s+(${COMMON_FILE_EXTENSIONS})\\b`,
  'gi'
);

const SPOKEN_LIST_NUMBER_WORDS: Record<number, string[]> = {
  1: ['one', 'first', '1'],
  2: ['two', 'second', '2'],
  3: ['three', 'third', '3'],
  4: ['four', 'fourth', '4'],
  5: ['five', 'fifth', '5'],
  6: ['six', 'sixth', '6'],
  7: ['seven', 'seventh', '7'],
  8: ['eight', 'eighth', '8'],
  9: ['nine', 'ninth', '9'],
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function shouldReplaceSingleEntity(prevWord: string, nextWord: string): boolean {
  const cleanPrev = prevWord.replace(/[.,!?;:]+$/g, '');
  const cleanNext = nextWord.replace(/[.,!?;:]+$/g, '');
  if (!cleanPrev || !cleanNext) return false;
  if (WEEKDAYS_OR_MONTHS.test(cleanPrev) && WEEKDAYS_OR_MONTHS.test(cleanNext)) return true;
  if (NUMBER_WORD_RE.test(cleanPrev) && NUMBER_WORD_RE.test(cleanNext)) return true;
  if (/^[A-Z][a-z]+$/.test(cleanPrev) && /^[A-Z][a-z]+$/.test(cleanNext)) return true;
  return false;
}

function toPhoneticSkeleton(raw: string): string {
  let s = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!s) return '';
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

/**
 * Builds a concise vocabulary prompt string from active custom dictionary entries
 * and starter engineering terms for Whisper initial_prompt biasing.
 */
export function buildWhisperInitialPrompt(dictionary: DictionaryEntry[] = []): string {
  const seen = new Set<string>();
  const terms: string[] = [];

  for (const entry of dictionary) {
    if (!entry.isEnabled) continue;
    const term = entry.replacement.trim();
    if (!term) continue;
    const key = term.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      terms.push(term);
    }
  }

  for (const fallback of DEFAULT_HOTWORDS) {
    const key = fallback.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      terms.push(fallback);
    }
  }

  const promptBody = terms.slice(0, 24).join(', ');
  return promptBody ? `Vocabulary: ${promptBody}.` : '';
}

/**
 * Stage 1: Deterministic vocabulary, built-in technical casing guards, and fuzzy phonetic
 * custom-dictionary matching.
 */
export function applyDictionaryCasing(
  text: string,
  dictionary: DictionaryEntry[] = []
): string {
  let out = text;

  // Built-in deterministic casing & compound technical term normalization
  for (const [pattern, replacement] of BUILTIN_TECH_RULES) {
    out = out.replace(pattern, replacement);
  }

  const active = dictionary
    .filter((d) => d.isEnabled && (d.spokenTerm.trim().length > 0 || d.replacement.trim().length > 0))
    .map((d) => ({
      ...d,
      spoken: d.spokenTerm.trim() || d.replacement.trim(),
      target: d.replacement.trim(),
    }))
    .filter((d) => d.spoken.length > 0 && d.target.length > 0)
    .sort((a, b) => b.spoken.length - a.spoken.length);

  // Exact word-boundary dictionary replacements
  for (const entry of active) {
    const pattern = new RegExp(`\\b${escapeRegExp(entry.spoken)}\\b`, 'gi');
    out = out.replace(pattern, entry.target);
  }

  // Fuzzy phonetic window matching for multi-syllable brand names & custom nouns
  const fuzzyTargets = active.flatMap((entry) =>
    [entry.spoken, entry.target]
      .map((candidate) => ({
        compact: candidate.toLowerCase().replace(/[^a-z0-9]/g, ''),
        skeleton: toPhoneticSkeleton(candidate),
        wordCount: candidate.trim().split(/\s+/).length,
        replacement: entry.target,
      }))
      .filter((item) => item.compact.length >= 6 && item.skeleton.length >= 5)
  );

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

function rollbackBeforeScratch(before: string): string {
  const cleaned = before.replace(/[—–\-.,!?;:\s]+$/, '');
  if (!cleaned) return '';
  const lastBreak = Math.max(
    cleaned.lastIndexOf('\n'),
    cleaned.lastIndexOf('.'),
    cleaned.lastIndexOf('!'),
    cleaned.lastIndexOf('?')
  );
  if (lastBreak >= 0) {
    return cleaned.slice(0, lastBreak + 1).trimEnd();
  }
  const lastComma = cleaned.lastIndexOf(',');
  if (lastComma >= 0) {
    return cleaned.slice(0, lastComma).trimEnd();
  }
  return '';
}

/**
 * Stage 2: Offline self-correction, scratch-that rollback, and stutter cleanup.
 * Supports pivots delimited by em-dashes (—), en-dashes (–), hyphens (-), commas, periods, or whitespace,
 * and resolves clause restarts case-insensitively starting from token index 0.
 */
export function applySmartSelfCorrections(text: string): string {
  let out = text;

  const sepBefore = '(?:[—–\\-.,!;]\\s*|\\s+)';
  const sepAfter = '(?:\\s*[—–\\-.,!;]\\s*|\\s+|$)';
  // Require explicit multi-word phrases, OR mid-clause dash/comma framing around bare "actually"/"sorry"
  const strongPivots =
    '(?:wait[\\s,]+no|no[\\s,]+wait|sorry[\\s,]+no|actually[\\s,]+no)(?:[\\s,]+make\\s+(?:that|it))?|make\\s+that|or\\s+rather|sorry[\\s,]+i\\s+mean|i\\s+mean|wait[\\s,]+make\\s+(?:that|it)|actually[\\s,]+make\\s+(?:that|it)|scratch\\s+that|undo\\s+last|cancel\\s+that';
  const framedSinglePivots =
    '(?:[—–\\-,;]\\s*(?:actually|sorry)(?:\\s*,\\s*|\\s+))|(?:\\s+(?:actually|sorry)\\s*,\\s*)';

  const pivotRegex = new RegExp(
    `(?:${sepBefore}(?:${strongPivots})${sepAfter})|(?:${framedSinglePivots})`,
    'i'
  );

  let guard = 0;
  while (pivotRegex.test(out) && guard < 15) {
    guard += 1;
    const match = pivotRegex.exec(out);
    if (!match) break;

    const pivotText = match[0].toLowerCase();
    const isScratch = /\b(scratch\s+that|undo\s+last|cancel\s+that)\b/i.test(pivotText);
    const beforeRaw = out.slice(0, match.index).replace(/[—–\-.,!?;:\s]+$/, '').trimEnd();
    const afterRaw = out.slice(match.index + match[0].length).replace(/^[—–\-,\s]+/, '').trimStart();

    if (isScratch) {
      const rolled = rollbackBeforeScratch(beforeRaw);
      out = [rolled, afterRaw].filter(Boolean).join(' ');
      continue;
    }

    if (!afterRaw) {
      out = beforeRaw;
      break;
    }

    const beforeWords = beforeRaw ? beforeRaw.split(/\s+/) : [];
    const afterWords = afterRaw.split(/\s+/);
    const prevLast = beforeWords[beforeWords.length - 1]?.replace(/[.,!?;:—–\-]+$/, '') ?? '';
    const nextFirst = afterWords[0]?.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '') ?? '';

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

    const clauseWords = activeClause ? activeClause.split(/\s+/) : [];
    let restartIdx = -1;
    for (let idx = clauseWords.length - 1; idx >= 0; idx -= 1) {
      const wClean = clauseWords[idx].replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '').toLowerCase();
      if (wClean && wClean === nextFirst.toLowerCase()) {
        restartIdx = idx;
        break;
      }
    }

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
    } else if (prefixBeforeClause) {
      out = [prefixBeforeClause, afterRaw].filter(Boolean).join(' ');
    } else if (beforeWords.length <= 8) {
      out = afterRaw;
    } else {
      const keepLen = Math.max(0, beforeWords.length - 6);
      out = [beforeWords.slice(0, keepLen).join(' '), afterRaw].filter(Boolean).join(' ');
    }
  }

  // Inline entity swaps without explicit dash/comma ("Tuesday no Thursday", "50 sorry 60")
  out = out.replace(
    /\b([A-Za-z0-9]+(?:[:/.][A-Za-z0-9]+)?)(?:[.,]?\s+|\s+)(?:actually|sorry|no|instead)(?:[.,]?\s+|\s+)([A-Za-z0-9]+(?:[:/.][A-Za-z0-9]+)?)\b/gi,
    (full, prevW: string, nextW: string) =>
      shouldReplaceSingleEntity(prevW, nextW) ? nextW : full
  );

  // Collapse unintentional single-word stutters ("I I think", "the the report")
  out = out.replace(/\b(i|we|you|they|the|a|an|to|in|on|is|are|for|and|but)\s+\1\b/gi, '$1');

  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

function capitalizeSentences(text: string): string {
  const lines = text.split('\n');
  const formattedLines = lines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';
    if (URL_OR_EMAIL_LINE_RE.test(trimmed) || IDENTIFIER_OR_SYMBOL_TOKEN_RE.test(trimmed)) {
      return trimmed;
    }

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

/**
 * Stage 3: Removes vocal fillers, inline discourse "like"/"you know", and leading hedge openers,
 * collapses orphaned/dangling commas, and restores clean sentence capitalization.
 */
export function cleanFillersAndPunctuation(
  text: string,
  removeFillers = true,
  isCodeMode = false
): string {
  let out = text;

  if (removeFillers) {
    // 1. Strip vocal fillers (with any trailing comma) and trim leading whitespace
    out = out.replace(/\b(um+|uh+|uhm+|er+|erm+|ah+)\b[ \t,]*/gi, ' ').trimStart();

    // 2. Strip comma-bracketed inline discourse fillers (", like," -> " ") so no dangling comma stays
    out = out.replace(/[ \t]*,[ \t]*(?:like|you\s+know|i\s+mean|basically)[ \t]*,[ \t]*/gi, ' ');
    out = out.replace(/(?:^|[ \t]+)(?:you\s+know|i\s+mean)(?:[ \t]*,|[ \t]+|$)/gi, ' ').trimStart();

    // 3. Repeatedly strip leading hedge openers at start of text or new sentence
    let prev = '';
    let pass = 0;
    while (out !== prev && pass < 4) {
      prev = out;
      pass += 1;
      out = out
        .replace(
          /(^|[.!?]\s+|\n)[ \t]*(?:so,?\s+)?i\s+was\s+(?:just\s+)?thinking(?:\s*,[ \t]*|[ \t]+(?=(?:we|i|you|they|he|she|it|maybe|probably|perhaps|this|that|there)\b))/gi,
          '$1'
        )
        .replace(
          /(^|[.!?]\s+|\n)[ \t]*(?:so|well|basically|actually|honestly|literally|like|you\s+know|i\s+mean)\s*,[ \t]*/gi,
          '$1'
        )
        .trimStart();
    }
  }

  // 4. Clean orphaned, repeated, or misplaced punctuation left after removals
  out = out
    .replace(/[ \t]*,[ \t]*(?:,[ \t]*)+/g, ', ')
    .replace(/(^|[.!?]\s+|\n)[,;:—–\-]+\s*/g, '$1')
    .replace(/[ \t]+([.,!?;:])/g, '$1')
    .replace(/[ \t]*,\s*([.!?])/g, '$1')
    .replace(/([,!?;])(?=[^\s\n"'”)\d])/g, '$1 ')
    .replace(/(:)([^\s\n"'”)/\\0-9])/g, '$1 $2')
    .replace(/(\.)(?=[A-Z])/g, '$1 ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (isCodeMode) {
    return out;
  }

  return capitalizeSentences(applySpokenSpecialCharacters(out));
}

/**
 * Stage 4: Formats spoken currency amounts ("1500 dollars" -> "$1,500", "2500 rupees" -> "₹2,500")
 * with comma-grouped thousands and optional decimals.
 */
export function formatCurrencyAndNumbers(text: string): string {
  let out = text.replace(
    /\$?\b(\d{1,3}(?:,\d{3})*|\d+)(\.\d{1,2})?\s+dollars?\b/gi,
    (_, intPart: string, decPart: string | undefined) => {
      const normalized = Number(intPart.replace(/,/g, ''));
      const formatted = Number.isFinite(normalized)
        ? normalized.toLocaleString('en-US')
        : intPart;
      return `$${formatted}${decPart ?? ''}`;
    }
  );

  out = out.replace(
    /₹?\b(\d{1,3}(?:,\d{3})*|\d+)(\.\d{1,2})?\s+(?:rupees?|inr)\b/gi,
    (_, intPart: string, decPart: string | undefined) => {
      const normalized = Number(intPart.replace(/,/g, ''));
      const formatted = Number.isFinite(normalized)
        ? normalized.toLocaleString('en-IN')
        : intPart;
      return `₹${formatted}${decPart ?? ''}`;
    }
  );

  return out;
}

function capitalizeListItem(item: string): string {
  const cleaned = item.replace(/^[\s,;:.\-–—]+|[\s,;]+$/g, '').replace(/\.$/, '').trim();
  if (!cleaned) return '';
  if (URL_OR_EMAIL_LINE_RE.test(cleaned)) return cleaned;
  return cleaned.replace(/^([a-z])/, (_, c: string) => c.toUpperCase());
}

/**
 * Stage 5: Detects inline spoken numbered lists with >= 2 sequential markers
 * ("one, ...; two, ...; three, ..." or "first, ... second, ...") and formats them
 * as clean numbered lines while preserving any lead-in header.
 */
export function formatSpokenLists(text: string): string {
  const wordAlternation = Object.entries(SPOKEN_LIST_NUMBER_WORDS)
    .flatMap(([num, words]) => words.map((w) => ({ num: Number(num), w })))
    .map((entry) => entry.w)
    .join('|');

  // Markers must sit at start of string or right after ":", ";", ".", "!", "?", or newline,
  // and be followed immediately by ",", ".", ":", or ")" + whitespace.
  const markerRe = new RegExp(
    `(?:^|([:;?!\\n]|\\.))\\s*(${wordAlternation})[.,:)]\\s+`,
    'gi'
  );

  const rawMatches: Array<{
    num: number;
    markerStart: number;
    leadBoundaryEnd: number;
    contentStart: number;
    boundaryChar: string;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(text)) !== null) {
    const boundaryChar = m[1] ?? '';
    const token = m[2].toLowerCase();
    const matchedEntry = Object.entries(SPOKEN_LIST_NUMBER_WORDS).find(([, forms]) =>
      forms.includes(token)
    );
    if (!matchedEntry) continue;

    const num = Number(matchedEntry[0]);
    const boundaryEnd = boundaryChar ? m.index + boundaryChar.length : m.index;
    rawMatches.push({
      num,
      markerStart: m.index,
      leadBoundaryEnd: boundaryEnd,
      contentStart: m.index + m[0].length,
      boundaryChar,
    });
  }

  // Find a contiguous run starting at 1 -> 2 (-> 3 -> ...)
  const startIdx = rawMatches.findIndex((item) => item.num === 1);
  if (startIdx < 0) return text;

  const sequence: typeof rawMatches = [rawMatches[startIdx]];
  let expectedNext = 2;
  for (let i = startIdx + 1; i < rawMatches.length && expectedNext <= 9; i += 1) {
    if (rawMatches[i].num === expectedNext) {
      sequence.push(rawMatches[i]);
      expectedNext += 1;
    }
  }

  // Must contain at least 2 sequential list items so normal "one," usage is untouched
  if (sequence.length < 2) {
    return text;
  }

  const header = text.slice(0, sequence[0].leadBoundaryEnd).trim();
  const formattedItems: string[] = [];

  for (let i = 0; i < sequence.length; i += 1) {
    const start = sequence[i].contentStart;
    const end = i + 1 < sequence.length ? sequence[i + 1].markerStart : text.length;
    const rawItem = text.slice(start, end);
    const cleaned = capitalizeListItem(rawItem);
    if (cleaned) {
      formattedItems.push(`${i + 1}. ${cleaned}`);
    }
  }

  if (formattedItems.length < 2) {
    return text;
  }

  return header ? `${header}\n${formattedItems.join('\n')}` : formattedItems.join('\n');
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

  out = out.replace(
    /\b([a-z0-9._-]+)\s+(?:at\s+the\s+rate|at)\s+([a-z0-9-]+(?:\.[a-z]{2,})+)\b/gi,
    (_, user: string, domain: string) => `${user.toLowerCase()}@${domain.toLowerCase()}`
  );

  return out;
}

export function applySpokenSpecialCharacters(text: string): string {
  let out = text
    .replace(/[ \t]*\b(?:under\s*score|underscore)\b[ \t]*/gi, '_')
    .replace(/[ \t]*\b(?:back[\s-]?slash)\b[ \t]*/gi, '\\')
    .replace(/[ \t]*\b(?:forward[\s-]?slash|slash)\b[ \t]*/gi, '/')
    .replace(/[ \t]*\b(?:at\s+sign|at\s+symbol)\b[ \t]*/gi, '@')
    .replace(/\b(?:hash\s*tag|hash\s+sign|pound\s+sign|number\s+sign)\b[ \t]*/gi, '#')
    .replace(/\b(?:dollar\s+sign)\b[ \t]*/gi, '$')
    .replace(/\b(\d+(?:\.\d+)?)\s+percent\b/gi, '$1%')
    .replace(/[ \t]*\b(?:percent\s+sign|percentage\s+sign)\b[ \t]*/gi, '%')
    .replace(/\b(?:ampersand|and\s+sign)\b/gi, '&')
    .replace(/[ \t]*\b(?:asterisk|star\s+sign)\b[ \t]*/gi, '*')
    .replace(/[ \t]*\b(?:plus\s+sign)\b[ \t]*/gi, '+')
    .replace(/[ \t]*\b(?:equals\s+sign)\b[ \t]*/gi, '=')
    .replace(/[ \t]*\btilde\b[ \t]*/gi, '~')
    .replace(/[ \t]*\bcaret\b[ \t]*/gi, '^')
    .replace(/[ \t]*\b(?:pipe\s+sign|vertical\s+bar)\b[ \t]*/gi, '|')
    .replace(/[ \t]*\b(?:open\s+curly\s+brace|open\s+brace)\b[ \t]*/gi, '{')
    .replace(/[ \t]*\b(?:close\s+curly\s+brace|close\s+brace)\b[ \t]*/gi, '}')
    .replace(/[ \t]*\b(?:open\s+square\s+bracket|open\s+bracket)\b[ \t]*/gi, '[')
    .replace(/[ \t]*\b(?:close\s+square\s+bracket|close\s+bracket)\b[ \t]*/gi, ']')
    .replace(/[ \t]*\b(?:less\s+than\s+sign|open\s+angle\s+bracket)\b[ \t]*/gi, '<')
    .replace(/[ \t]*\b(?:greater\s+than\s+sign|close\s+angle\s+bracket)\b[ \t]*/gi, '>');

  // Spoken file extensions ("index dot html", "app dot tsx")
  out = out.replace(
    FILE_EXTENSION_DOT_RE,
    (_, base: string, ext: string) => `${base}.${ext.toLowerCase()}`
  );

  // Spoken "dot"/"period" adjacent to symbol tokens or snake/path identifiers ("style_design/dot" -> "style_design/.")
  out = out
    .replace(/([_/\\@#~$%^&*+=|(\[{<])[ \t]*\b(?:dot|period)\b/gi, '$1.')
    .replace(/([A-Za-z0-9_-]*[_/\\][A-Za-z0-9_-]+)[ \t]+\b(?:dot|period)\b/gi, '$1.')
    .replace(/\b(?:dot|period)\b[ \t]*([_/\\@#~$%^&*+=|)\]}>])/gi, '.$1');

  return out;
}

function applySpokenPunctuationAndCommands(text: string): string {
  return applySpokenSpecialCharacters(normalizeSpokenDomains(text))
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

function ensureTerminalPunctuation(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (URL_OR_EMAIL_LINE_RE.test(trimmed) || IDENTIFIER_OR_SYMBOL_TOKEN_RE.test(trimmed)) {
    return trimmed;
  }
  if (/[.!?…,:;"/_\\~@#$%^*)\]}>]$/.test(trimmed)) return trimmed;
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
    [/[ \t]*\bequals(?:\s+sign)?\b[ \t]*/gi, ' = '],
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

  out = applySpokenSpecialCharacters(out);

  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

const TANGLISH_PAST_MAP: Record<string, string> = {
  submit: 'submitted',
  complete: 'completed',
  finish: 'finished',
  check: 'checked',
  send: 'sent',
  fix: 'fixed',
  update: 'updated',
  upload: 'uploaded',
  push: 'pushed',
  start: 'started',
  create: 'created',
  deploy: 'deployed',
  test: 'tested',
  prepare: 'prepared',
  review: 'reviewed',
  share: 'shared',
};

const TANGLISH_PHRASE_RULES: Array<[RegExp, string]> = [
  [/\bromba\s+nandri\b/gi, 'thank you very much'],
  [/\bpoitu\s+varen\b/gi, 'goodbye'],
  [/\bvanakkam\b/gi, 'hello'],
  [/\bvaanga\b/gi, 'welcome'],
  [/\bnandri\b/gi, 'thank you'],
  [/\bnaalaiku\b|\bnalaiku\b/gi, 'tomorrow'],
  [/\binnaiku\b|\biniku\b/gi, 'today'],
  [/\bnethu\b/gi, 'yesterday'],
  [/\bseekiram\b|\bseekram\b/gi, 'quickly'],
  [/\bappuram\b|\bapram\b/gi, 'then'],
  [/\bkonjam\b/gi, 'please'],
  [/\bippo\b|\bippa\b/gi, 'now'],
  [/\benakku\b|\bennaku\b/gi, 'for me'],
  [/\bnamakku\b/gi, 'for us'],
  [/\bnaanga\b/gi, 'we'],
  [/\bnaan\b/gi, 'I'],
  [/\bneenga\b/gi, 'you'],
  [/\bunga\b/gi, 'your'],
  [/\benga\b/gi, 'our'],
];

/**
 * Normalizes residual Tanglish particles and verb helpers (e.g., "submit pannitten",
 * "review pannunga") into clean English while leaving pure English untouched.
 */
export function normalizeTanglishArtifacts(text: string, removeFillers: boolean): string {
  let out = text;

  if (removeFillers) {
    out = out.replace(/(?:^|(?<=\s))(?:machan|machi|da|di|seri|sari|aiyo|ayyo)\b[,\s]*/gi, '');
  }

  out = out.replace(
    /\b([a-z]+)\s+(?:pannitten|paniten|pannitom)\b/gi,
    (_, verb: string) => TANGLISH_PAST_MAP[verb.toLowerCase()] ?? `${verb}ed`
  );
  out = out.replace(/\b([a-z]+)\s+pannalama\b/gi, (_, verb: string) => `can we ${verb}`);
  out = out.replace(/\b([a-z]+)\s+panren\b/gi, (_, verb: string) => `will ${verb}`);
  out = out.replace(/\b([a-z]+)\s+(?:pannunga|panunga|pannu)\b/gi, (_, verb: string) => verb);
  out = out.replace(/\b([a-z]+)\s+(?:aachu|aagiduchu)\b/gi, (_, word: string) =>
    word.toLowerCase() === 'ready' ? 'is ready' : `${word} happened`
  );

  for (const [pattern, replacement] of TANGLISH_PHRASE_RULES) {
    out = out.replace(pattern, replacement);
  }

  // Deduplicate accidental "I will" / "please please" after Tanglish replacement
  out = out
    .replace(/\bplease\s+please\b/gi, 'please')
    .replace(/\bI\s+will\b/gi, 'I will')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return out;
}

function runPostProcessingPipeline(rawText: string, options: FormatOptions): string {
  // Expand snippets first so downstream stages clean and format them uniformly
  let working = applySnippets(rawText, options.snippets);

  // 0. Offline Tanglish cleanup when Tamil / Tanglish mode is active
  if (options.tanglishMode || options.language?.toLowerCase().startsWith('ta')) {
    working = normalizeTanglishArtifacts(working, options.removeFillers);
  }

  // 1. Dictionary & technical casing pass
  working = applyDictionaryCasing(working, options.dictionary);

  // 2. Self-correction & clause-restart resolution
  if (options.smartRewrite !== false) {
    working = applySmartSelfCorrections(working);
  }

  // 3. Filler removal & punctuation hygiene
  working = cleanFillersAndPunctuation(
    working,
    options.removeFillers,
    options.toneMode === 'code'
  );

  // 4. Currency & number formatting
  working = formatCurrencyAndNumbers(working);

  return working;
}

export function formatLivePreview(rawText: string, options: FormatOptions): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  const working = runPostProcessingPipeline(trimmed, options);
  if (!working) return '';

  if (options.toneMode === 'code') {
    return formatAsCode(working);
  }

  const punctuated = capitalizeSentences(applySpokenPunctuationAndCommands(working));
  return formatSpokenLists(punctuated);
}

export function formatDictationText(rawText: string, options: FormatOptions): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  const working = runPostProcessingPipeline(trimmed, options);
  if (!working) return '';

  switch (options.toneMode) {
    case 'email':
      return formatSpokenLists(formatAsEmail(working));
    case 'chat':
      return formatSpokenLists(formatAsChat(working));
    case 'code':
      return formatAsCode(working);
    case 'clean':
    default: {
      const punctuated = capitalizeSentences(applySpokenPunctuationAndCommands(working));
      const formattedList = formatSpokenLists(punctuated);
      // Do not append a period after a multi-line formatted list
      if (formattedList !== punctuated) {
        return formattedList;
      }
      return ensureTerminalPunctuation(formattedList);
    }
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
