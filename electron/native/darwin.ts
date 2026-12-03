import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import koffi from 'koffi';
import { classifyActiveApp } from './appContext';
import { withClipboardPaste } from './clipboardHelper';
import type { ActiveAppContext, PasteResult } from '../shared/types';

const execFileAsync = promisify(execFile);

const KVK_ANSI_V = 9;
const KCG_EVENT_FLAG_MASK_COMMAND = 0x00100000;
const KCG_HID_EVENT_TAP = 0;

interface DarwinCG {
  CGEventCreateKeyboardEvent: (source: unknown, virtualKey: number, keyDown: boolean) => unknown;
  CGEventSetFlags: (event: unknown, flags: bigint) => void;
  CGEventPost: (tap: number, event: unknown) => void;
  CFRelease: (cf: unknown) => void;
}

let cgBindings: DarwinCG | null = null;

function getCGBindings(): DarwinCG {
  if (cgBindings) return cgBindings;
  const cg = koffi.load(
    '/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics'
  );
  const cf = koffi.load(
    '/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation'
  );
  cgBindings = {
    CGEventCreateKeyboardEvent: cg.func(
      'void* CGEventCreateKeyboardEvent(void* source, uint16 virtualKey, bool keyDown)'
    ),
    CGEventSetFlags: cg.func('void CGEventSetFlags(void* event, uint64 flags)'),
    CGEventPost: cg.func('void CGEventPost(uint32 tap, void* event)'),
    CFRelease: cf.func('void CFRelease(void* cf)'),
  };
  return cgBindings;
}

export async function getDarwinActiveAppContext(): Promise<ActiveAppContext | null> {
  try {
    const script = `
      tell application "System Events"
        set frontApp to first application process whose frontmost is true
        set appName to name of frontApp
        set winTitle to ""
        try
          set winTitle to name of front window of frontApp
        end try
        set appPid to unix id of frontApp
        return appName & "\t" & winTitle & "\t" & appPid
      end tell
    `;
    const { stdout } = await execFileAsync('osascript', ['-e', script], {
      timeout: 600,
    });
    const [appName = '', windowTitle = '', pidStr = '0'] = stdout.trim().split('\t');
    return classifyActiveApp({
      exePathOrName: appName,
      windowTitle,
      pid: Number(pidStr) || 0,
      currentPid: process.pid,
    });
  } catch {
    return null;
  }
}

export async function pasteTextDarwin(
  text: string,
  targetAppName = 'Active App'
): Promise<PasteResult> {
  if (!text) {
    return { success: false, targetApp: targetAppName, error: 'Empty text' };
  }

  const injected = await withClipboardPaste(text, async () => {
    try {
      const cg = getCGBindings();
      const down = cg.CGEventCreateKeyboardEvent(null, KVK_ANSI_V, true);
      const up = cg.CGEventCreateKeyboardEvent(null, KVK_ANSI_V, false);
      if (down && up) {
        cg.CGEventSetFlags(down, BigInt(KCG_EVENT_FLAG_MASK_COMMAND));
        cg.CGEventSetFlags(up, BigInt(KCG_EVENT_FLAG_MASK_COMMAND));
        cg.CGEventPost(KCG_HID_EVENT_TAP, down);
        cg.CGEventPost(KCG_HID_EVENT_TAP, up);
        cg.CFRelease(down);
        cg.CFRelease(up);
        return true;
      }
    } catch {
      // Fallback to System Events AppleScript if Accessibility permission allows it
      try {
        await execFileAsync('osascript', [
          '-e',
          'tell application "System Events" to keystroke "v" using command down',
        ]);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  });

  return {
    success: injected,
    targetApp: targetAppName,
    error: injected
      ? undefined
      : 'macOS Accessibility permission required to inject Cmd+V',
  };
}
