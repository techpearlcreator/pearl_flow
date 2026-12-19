import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DictionaryEntry } from '../types/dictation';
import {
  applyDictionaryCasing,
  applySmartSelfCorrections,
  buildWhisperInitialPrompt,
  cleanFillersAndPunctuation,
  formatCurrencyAndNumbers,
  formatDictationText,
  formatSpokenLists,
  normalizeTanglishArtifacts,
} from './formatter';
import { STARTER_DICTIONARY } from './storage';

const starterDict: DictionaryEntry[] = STARTER_DICTIONARY.map((entry, idx) => ({
  ...entry,
  id: `starter-${idx}`,
}));

const defaultOptions = {
  toneMode: 'clean' as const,
  removeFillers: true,
  smartRewrite: true,
  dictionary: starterDict,
  snippets: [],
};

test('Test 1: Filler words, hedge openers, and dangling commas', () => {
  const input =
    'Um, so I was thinking, uh, we should probably, like, push the release to Thursday instead of Tuesday.';
  assert.equal(
    formatDictationText(input, defaultOptions),
    'We should probably push the release to Thursday instead of Tuesday.'
  );

  // Direct stage check
  assert.equal(
    cleanFillersAndPunctuation(input, true),
    'We should probably push the release to Thursday instead of Tuesday.'
  );
});

test('Test 2: Em-dash self-correction and case-insensitive clause-restart from index 0', () => {
  const input = 'Send the invoice to Rohan—actually no, send it to Priya before 5 PM.';
  assert.equal(formatDictationText(input, defaultOptions), 'Send it to Priya before 5 PM.');

  // En-dash and hyphen variants + multi-sentence preservation
  assert.equal(
    applySmartSelfCorrections(
      'We finished the sprint. Send the invoice to Rohan–actually no, to Priya before 5 PM.'
    ),
    'We finished the sprint. Send the invoice to Priya before 5 PM.'
  );
  assert.equal(
    applySmartSelfCorrections('Schedule it on Tuesday - sorry no, make that Thursday.'),
    'Schedule it on Thursday.'
  );
});

test('Edge cases: No false self-corrections on normal actually/sorry prose', () => {
  assert.equal(
    applySmartSelfCorrections('I actually think FastAPI is fast. Sorry for the delay.'),
    'I actually think FastAPI is fast. Sorry for the delay.'
  );
  assert.equal(
    formatDictationText('We actually shipped on time and sorry for the noise.', defaultOptions),
    'We actually shipped on time and sorry for the noise.'
  );
});

test('Test 3: Spoken numbered list formatting and false-positive guards', () => {
  const input =
    'Three things to check today: one, Docker container logs; two, Nginx reverse proxy config; three, database backup status.';
  assert.equal(
    formatDictationText(input, defaultOptions),
    'Three things to check today:\n1. Docker container logs\n2. Nginx reverse proxy config\n3. Database backup status'
  );

  // Ordinals across sentences
  assert.equal(
    formatSpokenLists('First, check logs. Second, verify JWT token. Third, restart Nginx.'),
    '1. Check logs\n2. Verify JWT token\n3. Restart Nginx'
  );

  // Single "one" or mid-sentence quantity phrases must NOT turn into a list
  const nonList1 = 'I have one question and two meetings later today.';
  assert.equal(formatSpokenLists(nonList1), nonList1);

  const nonList2 = 'On day one, we wrote code. On day two, we deployed.';
  assert.equal(formatSpokenLists(nonList2), nonList2);
});

test('Test 4: Technical jargon, starter dictionary, phonetic match, and Whisper prompt bias', () => {
  const input =
    'Check the fast API endpoint, verify the JWT token in postman, and update the SQLite schema.';
  assert.equal(
    formatDictationText(input, defaultOptions),
    'Check the FastAPI endpoint, verify the JWT token in Postman, and update the SQLite schema.'
  );

  assert.equal(
    applyDictionaryCasing('Run docker with nginx and fast api plus sequel lite.', []),
    'Run Docker with Nginx and FastAPI plus SQLite.'
  );

  const prompt = buildWhisperInitialPrompt([
    ...starterDict,
    { id: 'custom-1', spokenTerm: 'shunmugasteel', replacement: 'shunmugasteel', isEnabled: true },
  ]);
  assert.match(prompt, /FastAPI/);
  assert.match(prompt, /Postman/);
  assert.match(prompt, /SQLite/);
  assert.match(prompt, /shunmugasteel/);

  // Phonetic custom brand match
  assert.equal(
    formatDictationText('call shanmuga still tomorrow', {
      ...defaultOptions,
      dictionary: [
        ...starterDict,
        { id: 'brand-1', spokenTerm: 'shunmugasteel', replacement: 'shunmugasteel', isEnabled: true },
      ],
    }),
    'Call shunmugasteel tomorrow.'
  );
});

test('Test 5: Currency, decimal dollars, rupees, and multi-sentence syntax', () => {
  const input =
    "Meeting starts at 9:30 AM sharp, budget is 1500 dollars, don't forget to attach the PDF.";
  assert.equal(
    formatDictationText(input, defaultOptions),
    "Meeting starts at 9:30 AM sharp, budget is $1,500, don't forget to attach the PDF."
  );

  assert.equal(
    formatCurrencyAndNumbers('The license costs 1500.50 dollars or 125000 rupees per year.'),
    'The license costs $1,500.50 or ₹1,25,000 per year.'
  );
  assert.equal(formatCurrencyAndNumbers('Only 1 dollar left.'), 'Only $1 left.');
});

test('Extra false-positive guards, multi-sentence self-correction, and mixed currency', () => {
  assert.equal(
    formatDictationText(
      'I actually think the Docker container is healthy, so no need to restart it.',
      defaultOptions
    ),
    'I actually think the Docker container is healthy, so no need to restart it.'
  );
  assert.equal(
    formatDictationText(
      'Update the staging server. Actually no, update the production server and check the logs.',
      defaultOptions
    ),
    'Update the production server and check the logs.'
  );
  assert.equal(
    formatDictationText(
      'I have one question about the Nginx config and two minutes before the call.',
      defaultOptions
    ),
    'I have one question about the Nginx config and two minutes before the call.'
  );
  assert.equal(
    formatDictationText(
      "Quote is 2500.50 dollars or around 12000 rupees, let's confirm tomorrow.",
      defaultOptions
    ),
    "Quote is $2,500.50 or around ₹12,000, let's confirm tomorrow."
  );
});

test('Spoken special characters: underscore, slash, backslash, extensions, and symbol combinations', () => {
  assert.equal(formatDictationText('style underscore design slash dot', defaultOptions), 'style_design/.');
  assert.equal(
    formatDictationText('style underscore design forward slash dot', defaultOptions),
    'style_design/.'
  );
  assert.equal(
    formatDictationText('style underscore design backslash dot', defaultOptions),
    'style_design\\.'
  );
  assert.equal(
    formatDictationText('check src slash utils slash formatter dot ts', defaultOptions),
    'Check src/utils/formatter.ts.'
  );
  assert.equal(
    formatDictationText('add hashtag pearlflow and 50 percent discount', defaultOptions),
    'Add #Pearlflow and 50% discount.'
  );
  assert.equal(
    formatDictationText('my underscore var equals sign 42', { ...defaultOptions, toneMode: 'code' }),
    'my_var = 42'
  );
  assert.equal(
    formatDictationText('my underscore var equals sign 42', defaultOptions),
    'my_var=42'
  );
});

test('Spoken domains & regression safety', () => {
  assert.equal(formatDictationText('now dot in', defaultOptions), 'now.in');
  assert.equal(formatDictationText('now dot i can', defaultOptions), 'now.in');
  assert.equal(
    formatDictationText('there is a dot I can see', defaultOptions),
    'There is a dot I can see.'
  );
});

test('Tamil / Tanglish cleanup converts code-switched Tanglish to clean English', () => {
  assert.equal(
    formatDictationText('Machan naan naalaiku assignment submit pannitten comma konjam review pannunga', {
      ...defaultOptions,
      language: 'ta-IN',
    }),
    'I tomorrow assignment submitted, please review.'
  );
  assert.equal(
    normalizeTanglishArtifacts('Seri deployment check pannalama', true),
    'deployment can we check'
  );
  // Must not alter normal English mode
  assert.equal(
    formatDictationText('Check the assignment and submit it tomorrow.', defaultOptions),
    'Check the assignment and submit it tomorrow.'
  );
});
