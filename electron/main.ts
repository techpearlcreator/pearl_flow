import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  app,
  BrowserWindow,
  clipboard,
  desktopCapturer,
  ipcMain,
  session,
  type Tray,
} from 'electron';
import { GlobalHotkeyManager } from './native/hotkeyManager';
import {
  captureActiveWindow,
  getActiveAppContext,
  pasteTextToActiveApp,
  type CapturedTargetWindow,
} from './native/platform';
import type {
  DesktopPreferencesSync,
  GlobalDictationCommand,
  OverlayState,
  TranscriptionPriority,
  WhisperModelId,
  WhisperTask,
} from './shared/types';
import { WhisperManager } from './stt/whisperManager';
import { createAppTray } from './tray';
import {
  createOverlayWindow,
  positionOverlayOnActiveDisplay,
} from './windows/overlayWindow';

// Enforce single instance so global keyboard hook is never duplicated
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}

let isQuitting = false;
let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let tray: (Tray & { updateMenu?: (recording: boolean, overlayVisible: boolean) => void }) | null = null;

let isRecordingState = false;
let isHandsFreeLockedState = false;
let showOverlayAlways = true;
let activeWhisperModel: WhisperModelId = 'onnx-community/whisper-base.en';
let capturedTarget: CapturedTargetWindow | null = null;

let hotkeyManager: GlobalHotkeyManager | null = null;
let whisperManager: WhisperManager | null = null;

function resolveAppIcon(): string {
  const appRoot = app.getAppPath();
  const candidates = [
    path.join(appRoot, 'public', 'pwa-192x192.png'),
    path.join(appRoot, 'dist', 'pwa-192x192.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

function resolveRendererUrl(): string {
  if (process.env.VITE_DEV_SERVER_URL) {
    return process.env.VITE_DEV_SERVER_URL;
  }
  const indexHtml = path.join(app.getAppPath(), 'dist', 'index.html');
  return pathToFileURL(indexHtml).toString();
}

function sendGlobalCommand(cmd: GlobalDictationCommand): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('dictation:global-command', cmd);
  }
}

function syncTrayMenu(): void {
  const overlayVisible = Boolean(overlayWindow && !overlayWindow.isDestroyed() && overlayWindow.isVisible());
  tray?.updateMenu?.(isRecordingState, overlayVisible);
}

function showMainStudio(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.show();
  mainWindow.focus();
}

function createWindows(): void {
  const preloadPath = path.join(__dirname, 'preload.cjs');
  const rendererUrl = resolveRendererUrl();
  const iconPath = resolveAppIcon();

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 880,
    minHeight: 600,
    title: 'Pearlflow — Desktop Dictation Studio',
    icon: iconPath,
    backgroundColor: '#09090B',
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadURL(rendererUrl);

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // Minimize to background tray on close so global shortcuts stay active
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  overlayWindow = createOverlayWindow({ preloadPath, rendererUrl });
  overlayWindow.once('ready-to-show', () => {
    if (showOverlayAlways && overlayWindow && !overlayWindow.isDestroyed()) {
      overlayWindow.showInactive();
      syncTrayMenu();
    }
  });
}

function setupPermissions(): void {
  const allowedPermissions = new Set([
    'media',
    'microphone',
    'clipboard-read',
    'clipboard-sanitized-write',
  ]);

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });

  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
    return allowedPermissions.has(permission);
  });

  // Enable system loopback audio capture on Windows for bot-free offline Meeting Note Taker
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      if (sources.length > 0) {
        callback({
          video: sources[0],
          ...(process.platform === 'win32' ? { audio: 'loopback' } : {}),
        });
        return;
      }
    } catch {
      // Ignore if desktop capture isn't permitted
    }
    callback(null);
  });
}

function setupIpcHandlers(): void {
  ipcMain.handle('desktop:sync-preferences', (_event, prefs: DesktopPreferencesSync) => {
    showOverlayAlways = prefs.showOverlayAlways;
    activeWhisperModel = prefs.whisperModel;
    whisperManager?.setDualEngineEnabled(Boolean(prefs.dualEngineLive));

    hotkeyManager?.updateConfig({
      hotkeyMode: prefs.hotkeyMode,
      customHotkey: prefs.customHotkey,
      captureMode: prefs.captureMode,
    });

    if (overlayWindow && !overlayWindow.isDestroyed()) {
      if (showOverlayAlways && !overlayWindow.isVisible()) {
        positionOverlayOnActiveDisplay(overlayWindow);
        overlayWindow.showInactive();
      } else if (!showOverlayAlways && !isRecordingState && overlayWindow.isVisible()) {
        overlayWindow.hide();
      }
      syncTrayMenu();
    }
  });

  ipcMain.handle('desktop:get-active-app', async () => {
    return getActiveAppContext();
  });

  ipcMain.handle(
    'desktop:inject-text',
    async (_event, text: string, autoPaste: boolean) => {
      const target = capturedTarget;
      capturedTarget = null;

      if (!text.trim()) {
        return { success: false, targetApp: 'None', error: 'Empty transcript' };
      }

      const mainFocused = Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused());
      if (!autoPaste || mainFocused || target?.context?.isPearlflow) {
        await clipboard.writeText(text);
        return {
          success: false,
          targetApp: mainFocused || target?.context?.isPearlflow ? 'Pearlflow' : 'Clipboard',
        };
      }

      return pasteTextToActiveApp(text, target);
    }
  );

  ipcMain.handle('stt:get-status', () => {
    return whisperManager?.getStatus();
  });

  ipcMain.handle('stt:init-model', async (_event, modelId: WhisperModelId) => {
    activeWhisperModel = modelId;
    if (!whisperManager) {
      throw new Error('Whisper manager is not initialized');
    }
    return whisperManager.initModel(modelId);
  });

  ipcMain.handle(
    'stt:transcribe',
    async (
      _event,
      samples: Float32Array,
      modelId: WhisperModelId,
      language: string,
      priority: TranscriptionPriority = 'final',
      initialPrompt?: string,
      task?: WhisperTask
    ) => {
      if (!whisperManager) {
        throw new Error('Whisper manager is not initialized');
      }
      const audio = samples instanceof Float32Array ? samples : new Float32Array(samples);
      return whisperManager.transcribe(
        audio,
        modelId || activeWhisperModel,
        language,
        priority,
        initialPrompt,
        task
      );
    }
  );

  ipcMain.on('overlay:push-state', (_event, state: OverlayState) => {
    isRecordingState = state.isRecording;
    isHandsFreeLockedState = state.isHandsFreeLocked;
    syncTrayMenu();

    if (!overlayWindow || overlayWindow.isDestroyed()) return;

    const shouldBeVisible =
      showOverlayAlways || state.isRecording || state.isProcessing || Boolean(state.lastToast);

    if (shouldBeVisible && !overlayWindow.isVisible()) {
      positionOverlayOnActiveDisplay(overlayWindow);
      overlayWindow.showInactive();
    } else if (!shouldBeVisible && overlayWindow.isVisible()) {
      overlayWindow.hide();
    }

    overlayWindow.webContents.send('overlay:state', state);
  });

  ipcMain.on('overlay:action', async (_event, action: string) => {
    if (action === 'open-studio') {
      showMainStudio();
      return;
    }
    if (action === 'open-notes') {
      showMainStudio();
      mainWindow?.webContents.send('overlay:action-forward', action);
      return;
    }
    if (action === 'hide-overlay') {
      showOverlayAlways = false;
      overlayWindow?.hide();
      syncTrayMenu();
      mainWindow?.webContents.send('overlay:action-forward', action);
      return;
    }
    if (action === 'toggle-recording') {
      if (!isRecordingState) {
        // Capture whichever app currently holds focus (overlay is non-focusable!)
        capturedTarget = await captureActiveWindow();
      }
      sendGlobalCommand({
        type: 'toggle',
        triggerSource: 'button',
        activeApp: capturedTarget?.context ?? null,
      });
      return;
    }
    mainWindow?.webContents.send('overlay:action-forward', action);
  });

  ipcMain.on('overlay:ignore-mouse-events', (_event, ignore: boolean) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    if (ignore) {
      overlayWindow.setIgnoreMouseEvents(true, { forward: true });
    } else {
      overlayWindow.setIgnoreMouseEvents(false);
    }
  });

  ipcMain.on('overlay:move-by', (_event, dx: number, dy: number) => {
    if (!overlayWindow || overlayWindow.isDestroyed()) return;
    const [x, y] = overlayWindow.getPosition();
    overlayWindow.setPosition(Math.round(x + dx), Math.round(y + dy), false);
  });

  ipcMain.on('desktop:open-studio', () => {
    showMainStudio();
  });
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return;

  setupPermissions();

  const modelsDir = path.join(app.getPath('userData'), 'models');
  const workerPath = path.join(__dirname, 'whisperWorker.cjs');

  whisperManager = new WhisperManager({
    workerPath,
    cacheDir: modelsDir,
    initialModelId: activeWhisperModel,
    onStatusChange: (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('stt:status', status);
      }
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        overlayWindow.webContents.send('stt:status', status);
      }
    },
  });

  setupIpcHandlers();
  createWindows();

  tray = createAppTray(resolveAppIcon(), {
    onOpenStudio: showMainStudio,
    onToggleOverlay: () => {
      if (!overlayWindow || overlayWindow.isDestroyed()) return;
      if (overlayWindow.isVisible()) {
        showOverlayAlways = false;
        overlayWindow.hide();
      } else {
        showOverlayAlways = true;
        positionOverlayOnActiveDisplay(overlayWindow);
        overlayWindow.showInactive();
      }
      syncTrayMenu();
    },
    onToggleDictation: async () => {
      if (!isRecordingState) {
        capturedTarget = await captureActiveWindow();
      }
      sendGlobalCommand({
        type: 'toggle',
        triggerSource: 'button',
        activeApp: capturedTarget?.context ?? null,
      });
    },
    onQuit: () => {
      isQuitting = true;
      app.quit();
    },
  });

  hotkeyManager = new GlobalHotkeyManager({
    isRecording: () => isRecordingState,
    isHandsFreeLocked: () => isHandsFreeLockedState,
    isPearlflowFocused: () =>
      Boolean(mainWindow && !mainWindow.isDestroyed() && mainWindow.isFocused()),
    onStart: async (locked, triggerSource) => {
      isRecordingState = true;
      isHandsFreeLockedState = locked;
      capturedTarget = await captureActiveWindow();
      if (overlayWindow && !overlayWindow.isDestroyed()) {
        positionOverlayOnActiveDisplay(overlayWindow);
        overlayWindow.showInactive();
      }
      sendGlobalCommand({
        type: 'start',
        triggerSource,
        activeApp: capturedTarget.context,
      });
      syncTrayMenu();
    },
    onLockHandsFree: () => {
      isHandsFreeLockedState = true;
      sendGlobalCommand({
        type: 'lock-hands-free',
        triggerSource: 'double-tap',
        activeApp: capturedTarget?.context ?? null,
      });
    },
    onStop: () => {
      isRecordingState = false;
      isHandsFreeLockedState = false;
      sendGlobalCommand({
        type: 'stop',
        triggerSource: 'hold',
        activeApp: capturedTarget?.context ?? null,
      });
      syncTrayMenu();
    },
    onCancel: () => {
      isRecordingState = false;
      isHandsFreeLockedState = false;
      capturedTarget = null;
      sendGlobalCommand({
        type: 'cancel',
        triggerSource: 'button',
        activeApp: null,
      });
      syncTrayMenu();
    },
  });

  try {
    hotkeyManager.start();
  } catch (err) {
    console.error('Failed to start global keyboard hook:', err);
  }

  // Pre-warm cached Whisper model silently if already downloaded
  if (whisperManager.isModelCached(activeWhisperModel)) {
    whisperManager.initModel(activeWhisperModel).catch(() => undefined);
  }
});

app.on('second-instance', () => {
  showMainStudio();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindows();
  } else {
    showMainStudio();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  hotkeyManager?.stop();
  whisperManager?.dispose();
  tray?.destroy();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
