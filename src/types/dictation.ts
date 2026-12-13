import type { WhisperModelId } from './desktop';

export type ToneMode = 'clean' | 'email' | 'chat' | 'code';

export type HotkeyOption =
  | 'right-alt'
  | 'ctrl-shift-d'
  | 'f8'
  | 'ctrl-space'
  | 'ctrl-shift-space'
  | 'space'
  | 'alt-space'
  | 'custom';

export type CaptureMode = 'smart' | 'hold' | 'toggle';

export type ThemeMode = 'dark' | 'light';

export type ActiveView = 'dictate' | 'notes' | 'history' | 'dictionary' | 'snippets' | 'settings';

export interface CustomHotkey {
  code: string;
  alt: boolean;
  ctrl: boolean;
  shift: boolean;
  meta: boolean;
  label: string;
}

export interface HistoryEntry {
  id: string;
  rawText: string;
  formattedText: string;
  toneMode: ToneMode;
  createdAt: number;
  durationMs: number;
  wordCount: number;
  language: string;
  isPinned: boolean;
  targetApp?: string;
}

export interface DictionaryEntry {
  id: string;
  spokenTerm: string;
  replacement: string;
  isEnabled: boolean;
}

export interface VoiceSnippet {
  id: string;
  triggerPhrase: string;
  expansionText: string;
  isEnabled: boolean;
}

export interface StudioPreferences {
  theme: ThemeMode;
  language: string;
  selectedDeviceId: string;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  removeFillers: boolean;
  smartRewrite: boolean;
  autoCopyOnStop: boolean;
  autoSaveHistory: boolean;
  defaultTone: ToneMode;
  autoPasteExternal: boolean;
  autoToneByApp: boolean;
  showOverlayAlways: boolean;
  whisperModel: WhisperModelId;
  dualEngineLive: boolean;
  bilingualNotes: boolean;
  warmMicEnabled: boolean;
  soundCuesEnabled: boolean;
  noiseSuppressionMode: boolean;
}

export type NoteSpeaker = 'you' | 'other';

export interface NoteSegment {
  id: string;
  timeLabel: string;
  text: string;
  originalText?: string;
  speaker?: NoteSpeaker;
}

export interface NoteSummary {
  keyPoints: string[];
  actionItems: string[];
  decisions: string[];
}

export interface NoteEntry {
  id: string;
  title: string;
  createdAt: number;
  durationMs: number;
  audioSource: 'mic' | 'system-mic';
  transcript: string;
  segments: NoteSegment[];
  summary: NoteSummary;
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}
