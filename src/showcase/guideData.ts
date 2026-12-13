export type GuideTabId = 'setup' | 'workflow' | 'tamil-notes' | 'commands' | 'faq';

export interface GuideTabOption {
  id: GuideTabId;
  label: string;
  shortLabel: string;
  eyebrow: string;
  title: string;
  summary: string;
}

export const GUIDE_TABS: GuideTabOption[] = [
  {
    id: 'setup',
    label: '1. First-Time Setup',
    shortLabel: '1. Setup',
    eyebrow: '2-Minute Start',
    title: 'Install, cache one local Whisper model, and dictate anywhere',
    summary:
      'Download Pearlflow once, let it cache a quantized CPU model on-device, and start holding Right Alt inside any Windows app.',
  },
  {
    id: 'workflow',
    label: '2. Hotkeys & Auto-Tone',
    shortLabel: '2. Hotkeys',
    eyebrow: 'Everyday Speed',
    title: 'Trigger modes, floating 3-icon capsule & active-app tone switching',
    summary:
      'Switch smoothly between quick Push-to-Talk replies and locked Hands-Free paragraphs without stealing cursor focus.',
  },
  {
    id: 'tamil-notes',
    label: '3. Tamil / Tanglish & Notes',
    shortLabel: '3. Tamil & Notes',
    eyebrow: 'Students & Meetings',
    title: 'Offline Tamil / Tanglish → English & bot-free Note Taker',
    summary:
      'Speak naturally in Tamil or Tanglish for clean English text, or record solo/meeting notes with You / Other speaker split.',
  },
  {
    id: 'commands',
    label: '4. Voice Commands & Models',
    shortLabel: '4. Commands',
    eyebrow: 'Power Controls',
    title: 'Spoken punctuation, Exact Live vs Dual-Engine & Whisper model picker',
    summary:
      'Use inline spoken punctuation, course corrections, phonetic dictionary bias, and choose the right local ONNX model.',
  },
  {
    id: 'faq',
    label: '5. Troubleshooting & Privacy',
    shortLabel: '5. FAQ & Fixes',
    eyebrow: 'Reliability',
    title: 'Quick fixes for permissions, mic clipping, background noise & backups',
    summary:
      'Practical answers for elevated Windows apps, Warm Mic audio retention, Noise Suppression, and JSON backups.',
  },
];

export const SETUP_STEPS = [
  {
    step: '01',
    title: 'Install Pearlflow v1.1.0',
    detail:
      'Run Pearlflow-Setup-1.1.0.exe (~241 MB NSIS installer with Start Menu & Tray shortcuts) or launch the standalone Portable build directly.',
    chip: 'Windows 10 / 11 x64',
  },
  {
    step: '02',
    title: 'Download an Offline Model',
    detail:
      'Go to Settings → Offline Whisper Engine and click Download Model once (~75 MB Base English, or ~250 MB Small Multilingual if using Tamil / Tanglish).',
    chip: 'Cached in %APPDATA%\\Pearlflow\\models',
  },
  {
    step: '03',
    title: 'Hold Right Alt & Speak',
    detail:
      'Focus inside Gmail, Slack, Antigravity, VS Code, or Chrome. Hold Right Alt, speak cleanly, and release to auto-paste and restore your old clipboard.',
    chip: '100% Offline After Setup',
  },
];

export const TRIGGER_MODES = [
  {
    mode: 'Hold + 2×Tap (Default)',
    gesture: 'Hold Right Alt · Double-Tap to Lock',
    desc: 'Hold for quick messages; double-tap quickly for hands-free paragraphs. Press once to stop or Esc to cancel.',
  },
  {
    mode: 'Hold Only',
    gesture: 'Push-to-Talk',
    desc: 'Records strictly while the hotkey is held down and formats immediately on key release.',
  },
  {
    mode: 'Toggle',
    gesture: 'Press Once Start / Stop',
    desc: 'Ideal for longer writing sessions without keeping a finger on a modifier key.',
  },
];

export const APP_AUTO_TONES = [
  { apps: 'Gmail · Outlook', tone: 'Email', behavior: 'Greeting & paragraph breaks, polite sign-off spacing.' },
  { apps: 'Slack · Discord · WhatsApp', tone: 'Chat', behavior: 'Crisp conversational sentences without stiff prose.' },
  { apps: 'VS Code · Terminal · PowerShell', tone: 'Code', behavior: 'Developer casing & symbol formatting (camel/snake case).' },
  { apps: 'Antigravity · Docs · Chrome', tone: 'Clean', behavior: 'Balanced writing with filler stripping & self-correction.' },
];

export const GUIDE_VOICE_COMMANDS = [
  { spoken: '"next line" / "move to next line"', output: 'Starts a new line cleanly' },
  { spoken: '"new paragraph" / "next paragraph"', output: 'Adds a blank-line paragraph break' },
  { spoken: '"comma"', output: 'Inserts ,' },
  { spoken: '"period" / "full stop"', output: 'Inserts .' },
  { spoken: '"question mark" / "exclamation mark"', output: 'Inserts ? or !' },
  { spoken: '"colon" / "semicolon"', output: 'Inserts : or ;' },
  { spoken: '"bullet point"', output: 'Starts a • bullet item' },
  { spoken: '"scratch that" / "undo last"', output: 'Removes the last spoken phrase' },
];

export const GUIDE_MODELS = [
  { name: 'Whisper Tiny (.en / Multi)', size: '~40–42 MB', role: 'Fastest CPU speed for older laptops & live preview' },
  { name: 'Whisper Base (.en / Multi)', size: '~75–78 MB', role: 'Balanced default for fast everyday English dictation' },
  { name: 'Whisper Small (.en / Multi)', size: '~245–250 MB', role: 'Best precision for accents, tech terms & Tamil/Tanglish' },
];

export const GUIDE_FAQ = [
  {
    q: 'Why does Paste not type inside an Administrator PowerShell or elevated app?',
    a: 'Windows UIPI blocks simulated keystrokes from a normal user app into an elevated Administrator window. Keep "Auto-copy formatted text on stop" enabled so Ctrl+V works anytime, or run Pearlflow at matching privileges.',
  },
  {
    q: 'The first half-second of my sentence gets cut off—how do I fix it?',
    a: 'Ensure "Warm Mic" is enabled in Settings so the local AudioWorklet ring buffer stays ready before you press Right Alt.',
  },
  {
    q: 'How do I close, hide, or quit the floating capsule pill?',
    a: 'Press Esc while recording to cancel, right-click the top capsule to hide it, or right-click the Pearlflow tray icon in your Windows taskbar to show/hide the capsule or quit.',
  },
  {
    q: 'How do I back up my Custom Dictionary, Voice Snippets, and History?',
    a: 'Open Settings → Backup & Restore to export or import a local JSON snapshot of your preferences, dictionary terms, snippets, and dictation history.',
  },
];
