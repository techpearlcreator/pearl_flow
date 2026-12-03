import koffi from 'koffi';
import { classifyActiveApp } from './appContext';
import { delay, withClipboardPaste } from './clipboardHelper';
import type { ActiveAppContext, PasteResult } from '../shared/types';

const INPUT_KEYBOARD = 1;
const KEYEVENTF_KEYUP = 0x0002;
const KEYEVENTF_EXTENDEDKEY = 0x0001;
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

const VK_SHIFT = 0x10;
const VK_CONTROL = 0x11;
const VK_MENU = 0x12; // Alt
const VK_LSHIFT = 0xa0;
const VK_RSHIFT = 0xa1;
const VK_LCONTROL = 0xa2;
const VK_RCONTROL = 0xa3;
const VK_LMENU = 0xa4;
const VK_RMENU = 0xa5;
const VK_LWIN = 0x5b;
const VK_RWIN = 0x5c;
const VK_V = 0x56;

interface Win32Bindings {
  GetForegroundWindow: () => unknown;
  SetForegroundWindow: (hwnd: unknown) => boolean;
  GetWindowTextW: (hwnd: unknown, buf: Uint16Array, maxCount: number) => number;
  GetWindowThreadProcessId: (hwnd: unknown, pidOut: [number]) => number;
  SendInput: (cInputs: number, pInputs: unknown[], cbSize: number) => number;
  GetAsyncKeyState: (vKey: number) => number;
  OpenProcess: (access: number, inherit: boolean, pid: number) => unknown;
  QueryFullProcessImageNameW: (
    hProc: unknown,
    flags: number,
    buf: Uint16Array,
    sizeOut: [number]
  ) => boolean;
  CloseHandle: (hObj: unknown) => boolean;
  inputSize: number;
}

let bindings: Win32Bindings | null = null;

function getBindings(): Win32Bindings {
  if (bindings) return bindings;

  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');

  const KEYBDINPUT = koffi.struct('PF_KEYBDINPUT', {
    wVk: 'uint16',
    wScan: 'uint16',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr',
  });

  const MOUSEINPUT = koffi.struct('PF_MOUSEINPUT', {
    dx: 'int32',
    dy: 'int32',
    mouseData: 'uint32',
    dwFlags: 'uint32',
    time: 'uint32',
    dwExtraInfo: 'uintptr',
  });

  const INPUT_UNION = koffi.union('PF_INPUT_UNION', {
    mi: MOUSEINPUT,
    ki: KEYBDINPUT,
  });

  const INPUT = koffi.struct('PF_INPUT', {
    type: 'uint32',
    u: INPUT_UNION,
  });

  bindings = {
    GetForegroundWindow: user32.func('void* __stdcall GetForegroundWindow()'),
    SetForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(void* hWnd)'),
    GetWindowTextW: user32.func(
      'int __stdcall GetWindowTextW(void* hWnd, uint16* lpString, int nMaxCount)'
    ),
    GetWindowThreadProcessId: user32.func(
      'uint32 __stdcall GetWindowThreadProcessId(void* hWnd, _Out_ uint32* lpdwProcessId)'
    ),
    SendInput: user32.func(
      'uint32 __stdcall SendInput(uint32 cInputs, _In_ PF_INPUT* pInputs, int cbSize)'
    ),
    GetAsyncKeyState: user32.func('int16 __stdcall GetAsyncKeyState(int vKey)'),
    OpenProcess: kernel32.func(
      'void* __stdcall OpenProcess(uint32 dwDesiredAccess, bool bInheritHandle, uint32 dwProcessId)'
    ),
    QueryFullProcessImageNameW: kernel32.func(
      'bool __stdcall QueryFullProcessImageNameW(void* hProcess, uint32 dwFlags, uint16* lpExeName, _Inout_ uint32* lpdwSize)'
    ),
    CloseHandle: kernel32.func('bool __stdcall CloseHandle(void* hObject)'),
    inputSize: koffi.sizeof(INPUT),
  };

  return bindings;
}

function makeKeyInput(wVk: number, dwFlags = 0) {
  return {
    type: INPUT_KEYBOARD,
    u: {
      ki: {
        wVk,
        wScan: 0,
        dwFlags,
        time: 0,
        dwExtraInfo: 0,
      },
    },
  };
}

function isKeyDown(win32: Win32Bindings, vk: number): boolean {
  return (win32.GetAsyncKeyState(vk) & 0x8000) !== 0;
}

export function getWin32ForegroundWindowHandle(): unknown {
  try {
    return getBindings().GetForegroundWindow();
  } catch {
    return null;
  }
}

export function getWin32ActiveAppContext(): ActiveAppContext | null {
  try {
    const win32 = getBindings();
    const hwnd = win32.GetForegroundWindow();
    if (!hwnd) return null;

    const titleBuf = new Uint16Array(512);
    const titleLen = win32.GetWindowTextW(hwnd, titleBuf, 512);
    const windowTitle =
      titleLen > 0
        ? Buffer.from(titleBuf.buffer, 0, titleLen * 2).toString('utf16le')
        : '';

    const pidOut: [number] = [0];
    win32.GetWindowThreadProcessId(hwnd, pidOut);
    const pid = pidOut[0] || 0;

    let exePath = '';
    if (pid > 0) {
      const hProc = win32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
      if (hProc) {
        try {
          const pathBuf = new Uint16Array(1024);
          const sizeOut: [number] = [1024];
          if (win32.QueryFullProcessImageNameW(hProc, 0, pathBuf, sizeOut)) {
            exePath = Buffer.from(pathBuf.buffer, 0, sizeOut[0] * 2).toString('utf16le');
          }
        } finally {
          win32.CloseHandle(hProc);
        }
      }
    }

    return classifyActiveApp({
      exePathOrName: exePath,
      windowTitle,
      pid,
      currentPid: process.pid,
    });
  } catch {
    return null;
  }
}

export async function pasteTextWin32(
  text: string,
  targetHwnd?: unknown,
  targetAppName = 'Active App'
): Promise<PasteResult> {
  if (!text) {
    return { success: false, targetApp: targetAppName, error: 'Empty text' };
  }

  const win32 = getBindings();

  // Wait briefly if user is still lifting Alt/Shift/Win/Ctrl from the dictation hotkey
  const modifierVks = [
    VK_CONTROL,
    VK_LCONTROL,
    VK_RCONTROL,
    VK_MENU,
    VK_LMENU,
    VK_RMENU,
    VK_SHIFT,
    VK_LSHIFT,
    VK_RSHIFT,
    VK_LWIN,
    VK_RWIN,
  ];
  for (let i = 0; i < 8; i += 1) {
    if (!modifierVks.some((vk) => isKeyDown(win32, vk))) break;
    await delay(18);
  }

  // Ensure the target window still has focus if we captured its handle
  if (targetHwnd) {
    const current = win32.GetForegroundWindow();
    if (current !== targetHwnd) {
      win32.SetForegroundWindow(targetHwnd);
      await delay(35);
    }
  }

  const sent = await withClipboardPaste(text, () => {
    // Release any lingering Alt/Shift/Ctrl keys, then inject Ctrl + V via SendInput
    const inputs: ReturnType<typeof makeKeyInput>[] = [];
    if (isKeyDown(win32, VK_RMENU)) {
      inputs.push(makeKeyInput(VK_RMENU, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP));
    }
    if (isKeyDown(win32, VK_LMENU)) {
      inputs.push(makeKeyInput(VK_LMENU, KEYEVENTF_KEYUP));
    }
    if (isKeyDown(win32, VK_MENU)) {
      inputs.push(makeKeyInput(VK_MENU, KEYEVENTF_KEYUP));
    }
    if (isKeyDown(win32, VK_SHIFT)) {
      inputs.push(makeKeyInput(VK_SHIFT, KEYEVENTF_KEYUP));
    }
    if (isKeyDown(win32, VK_RCONTROL)) {
      inputs.push(makeKeyInput(VK_RCONTROL, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP));
    }

    inputs.push(
      makeKeyInput(VK_CONTROL, 0),
      makeKeyInput(VK_V, 0),
      makeKeyInput(VK_V, KEYEVENTF_KEYUP),
      makeKeyInput(VK_CONTROL, KEYEVENTF_KEYUP)
    );

    return win32.SendInput(inputs.length, inputs, win32.inputSize) > 0;
  });

  return {
    success: sent,
    targetApp: targetAppName,
    error: !sent ? 'SendInput was blocked by OS privilege boundary (UIPI)' : undefined,
  };
}
