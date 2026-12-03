import type { ActiveAppContext, PasteResult } from '../shared/types';
import { getDarwinActiveAppContext, pasteTextDarwin } from './darwin';
import {
  getWin32ActiveAppContext,
  getWin32ForegroundWindowHandle,
  pasteTextWin32,
} from './win32';

export interface CapturedTargetWindow {
  context: ActiveAppContext | null;
  nativeHandle: unknown;
}

export async function captureActiveWindow(): Promise<CapturedTargetWindow> {
  if (process.platform === 'win32') {
    const nativeHandle = getWin32ForegroundWindowHandle();
    const context = getWin32ActiveAppContext();
    return { context, nativeHandle };
  }
  if (process.platform === 'darwin') {
    const context = await getDarwinActiveAppContext();
    return { context, nativeHandle: null };
  }
  return { context: null, nativeHandle: null };
}

export async function getActiveAppContext(): Promise<ActiveAppContext | null> {
  if (process.platform === 'win32') {
    return getWin32ActiveAppContext();
  }
  if (process.platform === 'darwin') {
    return getDarwinActiveAppContext();
  }
  return null;
}

export async function pasteTextToActiveApp(
  text: string,
  target?: CapturedTargetWindow | null
): Promise<PasteResult> {
  const targetApp = target?.context?.appName ?? 'Active App';
  if (process.platform === 'win32') {
    return pasteTextWin32(text, target?.nativeHandle, targetApp);
  }
  if (process.platform === 'darwin') {
    return pasteTextDarwin(text, targetApp);
  }
  return {
    success: false,
    targetApp,
    error: `Auto-paste not implemented for platform ${process.platform}`,
  };
}
