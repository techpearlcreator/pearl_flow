import type { WhisperModelId } from './desktop';

export type ToneMode = 'clean' | 'email' | 'chat' | 'code';

export type HotkeyOption =
  | 'ctrl-space'
  | 'right-alt'
  | 'ctrl-shift-space'
  | 'space'
  | 'alt-space'
  | 'custom';

export type CaptureMode = 'smart' | 'hold' | 'toggle';

export type ThemeMode = 'dark' | 'light';

export type ActiveView = 'dictate' | 'history' | 'dictionary' | 'snippets' | 'settings';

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
  autoCopyOnStop: boolean;
  autoSaveHistory: boolean;
  defaultTone: ToneMode;
  autoPasteExternal: boolean;
  autoToneByApp: boolean;
  showOverlayAlways: boolean;
  whisperModel: WhisperModelId;
  warmMicEnabled: boolean;
  soundCuesEnabled: boolean;
  noiseSuppressionMode: boolean;
}

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}
