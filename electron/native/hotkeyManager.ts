import { uIOhook, UiohookKey, type UiohookKeyboardEvent } from 'uiohook-napi';
import type {
  CaptureMode,
  CustomHotkey,
  DictationTriggerSource,
  HotkeyOption,
} from '../shared/types';

const HOLD_THRESHOLD_MS = 260;
const DOUBLE_TAP_WINDOW_MS = 340;

const SPECIAL_DOM_TO_UIOHOOK: Record<string, number> = {
  Space: UiohookKey.Space,
  AltRight: UiohookKey.AltRight,
  AltLeft: UiohookKey.Alt,
  ControlLeft: UiohookKey.Ctrl,
  ControlRight: UiohookKey.CtrlRight,
  ShiftLeft: UiohookKey.Shift,
  ShiftRight: UiohookKey.ShiftRight,
  MetaLeft: UiohookKey.Meta,
  MetaRight: UiohookKey.MetaRight,
  Escape: UiohookKey.Escape,
  Tab: UiohookKey.Tab,
  Enter: UiohookKey.Enter,
  Backspace: UiohookKey.Backspace,
  CapsLock: UiohookKey.CapsLock,
  Backquote: UiohookKey.Backquote,
  Minus: UiohookKey.Minus,
  Equal: UiohookKey.Equal,
  BracketLeft: UiohookKey.BracketLeft,
  BracketRight: UiohookKey.BracketRight,
  Backslash: UiohookKey.Backslash,
  Semicolon: UiohookKey.Semicolon,
  Quote: UiohookKey.Quote,
  Comma: UiohookKey.Comma,
  Period: UiohookKey.Period,
  Slash: UiohookKey.Slash,
  Insert: UiohookKey.Insert,
  Delete: UiohookKey.Delete,
  Home: UiohookKey.Home,
  End: UiohookKey.End,
  PageUp: UiohookKey.PageUp,
  PageDown: UiohookKey.PageDown,
  ArrowUp: UiohookKey.ArrowUp,
  ArrowDown: UiohookKey.ArrowDown,
  ArrowLeft: UiohookKey.ArrowLeft,
  ArrowRight: UiohookKey.ArrowRight,
  PrintScreen: UiohookKey.PrintScreen,
  ScrollLock: UiohookKey.ScrollLock,
  NumLock: UiohookKey.NumLock,
};

export function domCodeToUiohookKey(code: string): number | null {
  if (SPECIAL_DOM_TO_UIOHOOK[code] !== undefined) {
    return SPECIAL_DOM_TO_UIOHOOK[code];
  }
  if (code.startsWith('Key') && code.length === 4) {
    const letter = code.slice(3) as keyof typeof UiohookKey;
    return UiohookKey[letter] ?? null;
  }
  if (code.startsWith('Digit') && code.length === 6) {
    const digit = code.slice(5) as keyof typeof UiohookKey;
    return UiohookKey[digit] ?? null;
  }
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) {
    const fnKey = code as keyof typeof UiohookKey;
    return UiohookKey[fnKey] ?? null;
  }
  if (code in UiohookKey) {
    return UiohookKey[code as keyof typeof UiohookKey];
  }
  return null;
}

export interface HotkeyActionCallbacks {
  isRecording: () => boolean;
  isHandsFreeLocked: () => boolean;
  isPearlflowFocused: () => boolean;
  onStart: (locked: boolean, triggerSource: DictationTriggerSource) => void;
  onLockHandsFree: () => void;
  onStop: () => void;
  onCancel: () => void;
}

export class GlobalHotkeyManager {
  private hotkeyMode: HotkeyOption = 'right-alt';
  private customHotkey: CustomHotkey = {
    code: 'F8',
    alt: false,
    ctrl: false,
    shift: false,
    meta: false,
    label: 'F8',
  };
  private captureMode: CaptureMode = 'smart';
  private started = false;

  private pressedKeys = new Set<number>();
  private holdActive = false;
  private pressDownTime = 0;
  private lastTapUpTime = 0;
  private singleTapStopTimer: NodeJS.Timeout | null = null;
  private readonly callbacks: HotkeyActionCallbacks;

  constructor(callbacks: HotkeyActionCallbacks) {
    this.callbacks = callbacks;
  }

  public updateConfig(config: {
    hotkeyMode: HotkeyOption;
    customHotkey: CustomHotkey;
    captureMode: CaptureMode;
  }): void {
    this.hotkeyMode = config.hotkeyMode;
    this.customHotkey = config.customHotkey;
    this.captureMode = config.captureMode;
    this.resetGestureState();
  }

  public resetGestureState(): void {
    this.holdActive = false;
    if (this.singleTapStopTimer) {
      clearTimeout(this.singleTapStopTimer);
      this.singleTapStopTimer = null;
    }
  }

  public start(): void {
    if (this.started) return;
    this.started = true;

    uIOhook.on('keydown', this.handleKeyDown);
    uIOhook.on('keyup', this.handleKeyUp);
    uIOhook.start();
  }

  public stop(): void {
    if (!this.started) return;
    this.started = false;
    this.resetGestureState();
    this.pressedKeys.clear();
    uIOhook.off('keydown', this.handleKeyDown);
    uIOhook.off('keyup', this.handleKeyUp);
    try {
      uIOhook.stop();
    } catch {
      // Ignore shutdown errors
    }
  }

  private getPrimaryKeycode(): number | null {
    if (this.hotkeyMode === 'right-alt') return UiohookKey.AltRight;
    if (this.hotkeyMode === 'ctrl-shift-d') return UiohookKey.D;
    if (this.hotkeyMode === 'f8') return UiohookKey.F8;
    if (this.hotkeyMode === 'custom') return domCodeToUiohookKey(this.customHotkey.code);
    return UiohookKey.Space;
  }

  private matchesHotkeyDown(e: UiohookKeyboardEvent): boolean {
    if (this.hotkeyMode === 'space') {
      // Never hijack bare Spacebar globally in external apps
      return false;
    }
    if (this.hotkeyMode === 'right-alt') {
      return (
        e.keycode === UiohookKey.AltRight &&
        !e.shiftKey &&
        !e.metaKey
      );
    }
    if (this.hotkeyMode === 'ctrl-shift-d') {
      return (
        e.keycode === UiohookKey.D &&
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        !e.altKey
      );
    }
    if (this.hotkeyMode === 'f8') {
      return (
        e.keycode === UiohookKey.F8 &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !e.metaKey
      );
    }
    if (this.hotkeyMode === 'ctrl-space') {
      return (
        e.keycode === UiohookKey.Space &&
        e.ctrlKey &&
        !e.altKey &&
        !e.shiftKey &&
        !e.metaKey
      );
    }
    if (this.hotkeyMode === 'alt-space') {
      return (
        e.keycode === UiohookKey.Space &&
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      );
    }
    if (this.hotkeyMode === 'ctrl-shift-space') {
      return (
        e.keycode === UiohookKey.Space &&
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        !e.altKey
      );
    }

    const customCode = domCodeToUiohookKey(this.customHotkey.code);
    if (customCode === null) return false;
    return (
      e.keycode === customCode &&
      e.altKey === this.customHotkey.alt &&
      e.ctrlKey === this.customHotkey.ctrl &&
      e.shiftKey === this.customHotkey.shift &&
      e.metaKey === this.customHotkey.meta
    );
  }

  private readonly handleKeyDown = (e: UiohookKeyboardEvent): void => {
    const isRepeat = this.pressedKeys.has(e.keycode);
    this.pressedKeys.add(e.keycode);

    if (e.keycode === UiohookKey.Escape && this.callbacks.isRecording()) {
      this.resetGestureState();
      this.callbacks.onCancel();
      return;
    }

    if (isRepeat) return;
    if (!this.matchesHotkeyDown(e)) return;

    if (this.captureMode === 'toggle') {
      if (this.callbacks.isRecording()) {
        this.callbacks.onStop();
      } else {
        this.callbacks.onStart(true, 'toggle-key');
      }
      return;
    }

    if (this.captureMode === 'hold') {
      if (!this.holdActive) {
        this.holdActive = true;
        this.callbacks.onStart(false, 'hold');
      }
      return;
    }

    // Smart mode: Hold-to-Talk + Double-Tap Hands-Free Lock
    if (this.callbacks.isHandsFreeLocked()) {
      this.resetGestureState();
      this.callbacks.onStop();
      return;
    }

    const now = Date.now();
    const sinceLastTap = now - this.lastTapUpTime;

    if (this.singleTapStopTimer) {
      clearTimeout(this.singleTapStopTimer);
      this.singleTapStopTimer = null;
    }

    if (sinceLastTap <= DOUBLE_TAP_WINDOW_MS) {
      this.holdActive = false;
      if (this.callbacks.isRecording()) {
        this.callbacks.onLockHandsFree();
      } else {
        this.callbacks.onStart(true, 'double-tap');
      }
      return;
    }

    this.pressDownTime = now;
    this.holdActive = true;
    if (!this.callbacks.isRecording()) {
      this.callbacks.onStart(false, 'hold');
    }
  };

  private readonly handleKeyUp = (e: UiohookKeyboardEvent): void => {
    this.pressedKeys.delete(e.keycode);

    const primaryCode = this.getPrimaryKeycode();
    if (primaryCode === null || e.keycode !== primaryCode) return;

    if (this.captureMode === 'hold' && this.holdActive) {
      this.holdActive = false;
      this.callbacks.onStop();
      return;
    }

    if (
      this.captureMode === 'smart' &&
      this.holdActive &&
      !this.callbacks.isHandsFreeLocked()
    ) {
      this.holdActive = false;
      const heldMs = Date.now() - this.pressDownTime;

      if (heldMs >= HOLD_THRESHOLD_MS) {
        this.callbacks.onStop();
      } else {
        this.lastTapUpTime = Date.now();
        this.singleTapStopTimer = setTimeout(() => {
          this.singleTapStopTimer = null;
          if (!this.callbacks.isHandsFreeLocked() && this.callbacks.isRecording()) {
            this.callbacks.onStop();
          }
        }, DOUBLE_TAP_WINDOW_MS);
      }
    }
  };
}
