import path from 'node:path';
import { BrowserWindow, screen } from 'electron';

export const OVERLAY_WIDTH = 520;
export const OVERLAY_HEIGHT = 156;

export function createOverlayWindow(options: {
  preloadPath: string;
  rendererUrl: string;
}): BrowserWindow {
  const cursorPoint = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursorPoint);
  const workArea = display.workArea;

  const initialX = Math.round(workArea.x + (workArea.width - OVERLAY_WIDTH) / 2);
  const initialY = Math.round(workArea.y + workArea.height - OVERLAY_HEIGHT - 16);

  const overlay = new BrowserWindow({
    width: OVERLAY_WIDTH,
    height: OVERLAY_HEIGHT,
    x: initialX,
    y: initialY,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    focusable: false,
    skipTaskbar: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    show: false,
    type: process.platform === 'darwin' ? 'panel' : 'toolbar',
    webPreferences: {
      preload: options.preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (process.platform === 'darwin') {
    overlay.setAlwaysOnTop(true, 'floating');
    overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    overlay.setAlwaysOnTop(true, 'screen-saver');
  }

  // Click-through on transparent area, while forwarding mousemove to re-enable clicks on the pill
  overlay.setIgnoreMouseEvents(true, { forward: true });

  const sep = options.rendererUrl.includes('?') ? '&' : '?';
  const overlayUrl = `${options.rendererUrl}${sep}window=overlay`;
  overlay.loadURL(overlayUrl);

  return overlay;
}

export function positionOverlayOnActiveDisplay(overlay: BrowserWindow): void {
  if (overlay.isDestroyed()) return;
  const cursorPoint = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursorPoint);
  const workArea = display.workArea;
  const [width, height] = overlay.getSize();
  const [currentX, currentY] = overlay.getPosition();

  // Keep user's custom position if it sits comfortably inside the active display
  const withinDisplay =
    currentX >= workArea.x &&
    currentX + width <= workArea.x + workArea.width &&
    currentY >= workArea.y &&
    currentY + height <= workArea.y + workArea.height;

  if (!withinDisplay) {
    const nextX = Math.round(workArea.x + (workArea.width - width) / 2);
    const nextY = Math.round(workArea.y + workArea.height - height - 16);
    overlay.setPosition(nextX, nextY, false);
  }
}

export function resolveIconPath(appRoot: string): string {
  return path.join(appRoot, 'public', 'pwa-192x192.png');
}
