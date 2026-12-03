import { Menu, nativeImage, Tray } from 'electron';

export interface TrayCallbacks {
  onOpenStudio: () => void;
  onToggleOverlay: () => void;
  onToggleDictation: () => void;
  onQuit: () => void;
}

export function createAppTray(iconPath: string, callbacks: TrayCallbacks): Tray {
  const image = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  const tray = new Tray(image);
  tray.setToolTip('Pearlflow — Desktop Voice Dictation');

  const updateMenu = (isRecording = false, overlayVisible = true) => {
    const contextMenu = Menu.buildFromTemplate([
      {
        label: isRecording ? 'Stop Dictation' : 'Start Dictation',
        click: callbacks.onToggleDictation,
      },
      {
        label: overlayVisible ? 'Hide Floating Pill' : 'Show Floating Pill',
        click: callbacks.onToggleOverlay,
      },
      { type: 'separator' },
      {
        label: 'Open Pearlflow Studio',
        click: callbacks.onOpenStudio,
      },
      { type: 'separator' },
      {
        label: 'Quit Pearlflow',
        click: callbacks.onQuit,
      },
    ]);
    tray.setContextMenu(contextMenu);
  };

  updateMenu(false, true);
  tray.on('click', callbacks.onOpenStudio);

  return Object.assign(tray, { updateMenu });
}
