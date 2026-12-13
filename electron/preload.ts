import { contextBridge, ipcRenderer } from 'electron';
import type {
  ActiveAppContext,
  DesktopPreferencesSync,
  GlobalDictationCommand,
  OverlayState,
  PasteResult,
  TranscriptionPriority,
  WhisperModelId,
  WhisperStatus,
  WhisperTask,
} from './shared/types';

export interface PearlflowDesktopAPI {
  isDesktop: true;
  platform: NodeJS.Platform;
  syncPreferences: (prefs: DesktopPreferencesSync) => Promise<void>;
  getActiveAppContext: () => Promise<ActiveAppContext | null>;
  injectDictatedText: (text: string, autoPaste: boolean) => Promise<PasteResult>;
  initWhisperModel: (modelId: WhisperModelId) => Promise<WhisperStatus>;
  getWhisperStatus: () => Promise<WhisperStatus>;
  transcribeAudio: (
    samples: Float32Array,
    modelId: WhisperModelId,
    language: string,
    priority?: TranscriptionPriority,
    initialPrompt?: string,
    task?: WhisperTask
  ) => Promise<string>;
  pushOverlayState: (state: OverlayState) => void;
  sendOverlayAction: (
    action:
      | 'toggle-recording'
      | 'cancel-recording'
      | 'cycle-tone'
      | 'toggle-note-capture'
      | 'open-notes'
      | 'open-studio'
      | 'hide-overlay'
  ) => void;
  setOverlayIgnoreMouseEvents: (ignore: boolean) => void;
  moveOverlayBy: (dx: number, dy: number) => void;
  openMainStudio: () => void;
  onGlobalDictationCommand: (cb: (cmd: GlobalDictationCommand) => void) => () => void;
  onWhisperStatus: (cb: (status: WhisperStatus) => void) => () => void;
  onOverlayState: (cb: (state: OverlayState) => void) => () => void;
  onOverlayAction: (cb: (action: string) => void) => () => void;
}

const api: PearlflowDesktopAPI = {
  isDesktop: true,
  platform: process.platform,
  syncPreferences: (prefs) => ipcRenderer.invoke('desktop:sync-preferences', prefs),
  getActiveAppContext: () => ipcRenderer.invoke('desktop:get-active-app'),
  injectDictatedText: (text, autoPaste) =>
    ipcRenderer.invoke('desktop:inject-text', text, autoPaste),
  initWhisperModel: (modelId) => ipcRenderer.invoke('stt:init-model', modelId),
  getWhisperStatus: () => ipcRenderer.invoke('stt:get-status'),
  transcribeAudio: (samples, modelId, language, priority = 'final', initialPrompt, task) =>
    ipcRenderer.invoke('stt:transcribe', samples, modelId, language, priority, initialPrompt, task),
  pushOverlayState: (state) => ipcRenderer.send('overlay:push-state', state),
  sendOverlayAction: (action) => ipcRenderer.send('overlay:action', action),
  setOverlayIgnoreMouseEvents: (ignore) =>
    ipcRenderer.send('overlay:ignore-mouse-events', ignore),
  moveOverlayBy: (dx, dy) => ipcRenderer.send('overlay:move-by', dx, dy),
  openMainStudio: () => ipcRenderer.send('desktop:open-studio'),

  onGlobalDictationCommand: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, cmd: GlobalDictationCommand) => cb(cmd);
    ipcRenderer.on('dictation:global-command', listener);
    return () => ipcRenderer.removeListener('dictation:global-command', listener);
  },
  onWhisperStatus: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, status: WhisperStatus) => cb(status);
    ipcRenderer.on('stt:status', listener);
    return () => ipcRenderer.removeListener('stt:status', listener);
  },
  onOverlayState: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, state: OverlayState) => cb(state);
    ipcRenderer.on('overlay:state', listener);
    return () => ipcRenderer.removeListener('overlay:state', listener);
  },
  onOverlayAction: (cb) => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => cb(action);
    ipcRenderer.on('overlay:action-forward', listener);
    return () => ipcRenderer.removeListener('overlay:action-forward', listener);
  },
};

contextBridge.exposeInMainWorld('pearlflowDesktop', api);
