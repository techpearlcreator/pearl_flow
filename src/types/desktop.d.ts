import type { PearlflowDesktopAPI } from '../../electron/preload';

export type {
  ActiveAppContext,
  DesktopPreferencesSync,
  GlobalDictationCommand,
  OverlayState,
  PasteResult,
  WhisperModelId,
  WhisperModelState,
  WhisperStatus,
} from '../../electron/shared/types';

declare global {
  interface Window {
    pearlflowDesktop?: PearlflowDesktopAPI;
  }
}
