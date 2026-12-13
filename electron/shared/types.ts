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

export type TranscriptionPriority = 'final' | 'chunk' | 'interim';

export type WhisperTask = 'transcribe' | 'translate';

export type CaptureMode = 'smart' | 'hold' | 'toggle';

export type DictationTriggerSource = 'hold' | 'double-tap' | 'toggle-key' | 'button';

export type WhisperModelId =
  | 'onnx-community/whisper-tiny.en'
  | 'onnx-community/whisper-tiny'
  | 'onnx-community/whisper-base.en'
  | 'onnx-community/whisper-base'
  | 'onnx-community/whisper-small.en'
  | 'onnx-community/whisper-small';

export interface CustomHotkey {
  code: string;
  alt: boolean;
  ctrl: boolean;
  shift: boolean;
  meta: boolean;
  label: string;
}

export interface ActiveAppContext {
  processName: string;
  appName: string;
  windowTitle: string;
  category: 'code' | 'email' | 'chat' | 'browser' | 'document' | 'general';
  suggestedTone: ToneMode;
  isPearlflow: boolean;
  pid: number;
  capturedAt: number;
}

export interface DesktopPreferencesSync {
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  language: string;
  autoPasteExternal: boolean;
  autoToneByApp: boolean;
  showOverlayAlways: boolean;
  whisperModel: WhisperModelId;
  dualEngineLive?: boolean;
  warmMicEnabled: boolean;
  soundCuesEnabled: boolean;
  noiseSuppressionMode: boolean;
}

export type WhisperModelState =
  | 'uninitialized'
  | 'downloading'
  | 'loading'
  | 'ready'
  | 'error';

export interface WhisperStatus {
  state: WhisperModelState;
  modelId: WhisperModelId;
  progress: number; // 0..100
  message: string;
  isCached: boolean;
}

export interface OverlayState {
  isRecording: boolean;
  isProcessing: boolean;
  isHandsFreeLocked: boolean;
  isNoteRecording: boolean;
  elapsedMs: number;
  waveformBars: number[];
  livePreviewText: string;
  committedPreviewText?: string;
  interimPreviewText?: string;
  lastToast: string | null;
  activeApp: ActiveAppContext | null;
  activeTone: ToneMode;
  theme: 'dark' | 'light';
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  whisperStatus: WhisperStatus;
}

export interface GlobalDictationCommand {
  type: 'start' | 'stop' | 'cancel' | 'lock-hands-free' | 'toggle';
  triggerSource: DictationTriggerSource;
  activeApp: ActiveAppContext | null;
}

export interface PasteResult {
  success: boolean;
  targetApp: string;
  error?: string;
}
