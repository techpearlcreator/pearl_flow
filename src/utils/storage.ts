import {
  DictionaryEntry,
  HistoryEntry,
  NoteEntry,
  StudioPreferences,
  VoiceSnippet,
} from '../types/dictation';

const KEYS = {
  HISTORY: 'pearlflow_history_v1',
  NOTES: 'pearlflow_notes_v1',
  DICTIONARY: 'pearlflow_dictionary_v1',
  SNIPPETS: 'pearlflow_snippets_v1',
  PREFERENCES: 'pearlflow_preferences_v1',
  COACH_STEP: 'pearlflow_coach_step_v1',
} as const;

// Migrate once from previous storage keys if present
function migrateLegacyKey(legacyKey: string, newKey: string): void {
  try {
    if (!localStorage.getItem(newKey)) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy) {
        localStorage.setItem(newKey, legacy);
      }
    }
  } catch {
    // ignore storage errors
  }
}

migrateLegacyKey('voxflow_history_v1', KEYS.HISTORY);
migrateLegacyKey('voxflow_dictionary_v1', KEYS.DICTIONARY);
migrateLegacyKey('voxflow_snippets_v1', KEYS.SNIPPETS);
migrateLegacyKey('voxflow_preferences_v1', KEYS.PREFERENCES);

export const DEFAULT_PREFERENCES: StudioPreferences = {
  theme: 'dark',
  language: 'en-US',
  selectedDeviceId: '',
  hotkeyMode: 'right-alt',
  customHotkey: {
    code: 'F8',
    alt: false,
    ctrl: false,
    shift: false,
    meta: false,
    label: 'F8',
  },
  captureMode: 'smart',
  removeFillers: true,
  smartRewrite: true,
  autoCopyOnStop: true,
  autoSaveHistory: true,
  defaultTone: 'clean',
  autoPasteExternal: true,
  autoToneByApp: true,
  showOverlayAlways: true,
  whisperModel: 'onnx-community/whisper-base.en',
  dualEngineLive: false,
  bilingualNotes: false,
  warmMicEnabled: true,
  soundCuesEnabled: true,
  noiseSuppressionMode: false,
};

export const STARTER_DICTIONARY: Omit<DictionaryEntry, 'id'>[] = [
  { spokenTerm: 'pearl flow', replacement: 'Pearlflow', isEnabled: true },
  { spokenTerm: 'fast api', replacement: 'FastAPI', isEnabled: true },
  { spokenTerm: 'postman', replacement: 'Postman', isEnabled: true },
  { spokenTerm: 'sql lite', replacement: 'SQLite', isEnabled: true },
  { spokenTerm: 'nginx', replacement: 'Nginx', isEnabled: true },
  { spokenTerm: 'docker', replacement: 'Docker', isEnabled: true },
  { spokenTerm: 'jwt', replacement: 'JWT', isEnabled: true },
  { spokenTerm: 'tailwind css', replacement: 'Tailwind CSS', isEnabled: true },
  { spokenTerm: 'postgress', replacement: 'PostgreSQL', isEnabled: true },
  { spokenTerm: 'next js', replacement: 'Next.js', isEnabled: true },
  { spokenTerm: 'type script', replacement: 'TypeScript', isEnabled: true },
  { spokenTerm: 'github', replacement: 'GitHub', isEnabled: true },
];

export const STARTER_SNIPPETS: Omit<VoiceSnippet, 'id'>[] = [
  {
    triggerPhrase: 'insert sign off',
    expansionText: 'Best regards,\nAlex',
    isEnabled: true,
  },
  {
    triggerPhrase: 'insert availability',
    expansionText:
      'I am available Tuesday or Thursday between 10:00 AM and 2:00 PM. Let me know what works best for you.',
    isEnabled: true,
  },
  {
    triggerPhrase: 'insert code review note',
    expansionText: 'LGTM overall — left a couple of minor naming suggestions inline.',
    isEnabled: true,
  },
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadHistory(): HistoryEntry[] {
  const data = safeRead<HistoryEntry[]>(KEYS.HISTORY, []);
  return Array.isArray(data) ? data : [];
}

export function saveHistory(entries: HistoryEntry[]): void {
  safeWrite(KEYS.HISTORY, entries);
}

export function loadNotes(): NoteEntry[] {
  const data = safeRead<NoteEntry[]>(KEYS.NOTES, []);
  return Array.isArray(data) ? data : [];
}

export function saveNotes(entries: NoteEntry[]): void {
  safeWrite(KEYS.NOTES, entries);
}

export function loadDictionary(): DictionaryEntry[] {
  const data = safeRead<DictionaryEntry[]>(KEYS.DICTIONARY, []);
  return Array.isArray(data) ? data : [];
}

export function saveDictionary(entries: DictionaryEntry[]): void {
  safeWrite(KEYS.DICTIONARY, entries);
}

export function loadSnippets(): VoiceSnippet[] {
  const data = safeRead<VoiceSnippet[]>(KEYS.SNIPPETS, []);
  return Array.isArray(data) ? data : [];
}

export function saveSnippets(entries: VoiceSnippet[]): void {
  safeWrite(KEYS.SNIPPETS, entries);
}

export function loadPreferences(): StudioPreferences {
  const stored = safeRead<Partial<StudioPreferences>>(KEYS.PREFERENCES, {});
  const merged: StudioPreferences = {
    ...DEFAULT_PREFERENCES,
    ...stored,
    customHotkey: {
      ...DEFAULT_PREFERENCES.customHotkey,
      ...(stored.customHotkey ?? {}),
    },
  };

  try {
    const migratedFlag = 'pearlflow_hotkey_migrated_v2';
    if (!localStorage.getItem(migratedFlag)) {
      if (merged.hotkeyMode === 'alt-space' || merged.hotkeyMode === 'ctrl-space') {
        merged.hotkeyMode = 'right-alt';
        safeWrite(KEYS.PREFERENCES, merged);
      }
      localStorage.setItem(migratedFlag, '1');
    }
  } catch {
    // ignore storage errors
  }

  return merged;
}

export function savePreferences(prefs: StudioPreferences): void {
  safeWrite(KEYS.PREFERENCES, prefs);
}

export type SmartTipId =
  | 'try-hands-free'
  | 'try-hotkey'
  | 'try-voice-commands'
  | 'try-scratch-that'
  | 'try-floating-bar';

export interface SmartCoachState {
  holdCount: number;
  doubleTapCount: number;
  buttonClickCount: number;
  totalSessions: number;
  hasUsedVoiceCommand: boolean;
  hasUsedScratchThat: boolean;
  hasUsedFloatingBar: boolean;
  dismissedTips: SmartTipId[];
}

export const DEFAULT_SMART_COACH: SmartCoachState = {
  holdCount: 0,
  doubleTapCount: 0,
  buttonClickCount: 0,
  totalSessions: 0,
  hasUsedVoiceCommand: false,
  hasUsedScratchThat: false,
  hasUsedFloatingBar: false,
  dismissedTips: [],
};

export function loadSmartCoach(): SmartCoachState {
  const stored = safeRead<Partial<SmartCoachState>>(KEYS.COACH_STEP, {});
  return {
    ...DEFAULT_SMART_COACH,
    ...stored,
    dismissedTips: Array.isArray(stored.dismissedTips) ? stored.dismissedTips : [],
  };
}

export function saveSmartCoach(state: SmartCoachState): void {
  safeWrite(KEYS.COACH_STEP, state);
}

export function resetSmartCoach(): SmartCoachState {
  saveSmartCoach(DEFAULT_SMART_COACH);
  return { ...DEFAULT_SMART_COACH, dismissedTips: [] };
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export interface StudioBackupPayload {
  version: 1;
  exportedAt: string;
  preferences: StudioPreferences;
  dictionary: DictionaryEntry[];
  snippets: VoiceSnippet[];
  history: HistoryEntry[];
}

export function buildBackupPayload(
  preferences: StudioPreferences,
  dictionary: DictionaryEntry[],
  snippets: VoiceSnippet[],
  history: HistoryEntry[]
): StudioBackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    preferences,
    dictionary,
    snippets,
    history,
  };
}
