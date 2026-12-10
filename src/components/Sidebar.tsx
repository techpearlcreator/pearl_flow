import React from 'react';
import {
  BookOpen,
  FileText,
  History,
  Keyboard,
  Mic,
  NotebookPen,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ActiveView,
  CaptureMode,
  CustomHotkey,
  HotkeyOption,
  ToneMode,
} from '../types/dictation';
import { PearlflowLogo } from './PearlflowLogo';

interface SidebarProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  notesCount: number;
  historyCount: number;
  dictionaryCount: number;
  snippetsCount: number;
  hotkeyMode: HotkeyOption;
  customHotkey: CustomHotkey;
  captureMode: CaptureMode;
  activeTone: ToneMode;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenShortcuts: () => void;
}

const TONE_LABELS: Record<ToneMode, string> = {
  clean: 'Clean',
  email: 'Email',
  chat: 'Chat',
  code: 'Code',
};

const CAPTURE_LABELS: Record<CaptureMode, string> = {
  smart: 'Hold + 2×Tap Lock',
  hold: 'Hold to talk',
  toggle: 'Press to toggle',
};

export function formatHotkeyLabel(mode: HotkeyOption, custom: CustomHotkey): string {
  if (mode === 'right-alt') return 'Right Alt';
  if (mode === 'ctrl-shift-d') return 'Ctrl + Shift + D';
  if (mode === 'f8') return 'F8';
  if (mode === 'ctrl-space') return 'Ctrl + Space';
  if (mode === 'space') return 'Space';
  if (mode === 'alt-space') return 'Alt + Space';
  if (mode === 'ctrl-shift-space') return 'Ctrl + Shift + Space';
  return custom.label || 'F8';
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onSelectView,
  notesCount,
  historyCount,
  dictionaryCount,
  snippetsCount,
  hotkeyMode,
  customHotkey,
  captureMode,
  activeTone,
  mobileOpen,
  onCloseMobile,
  onOpenShortcuts,
}) => {
  const navItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'dictate', label: 'Dictate', icon: Mic },
    { id: 'notes', label: 'Note Taker', icon: NotebookPen, count: notesCount },
    { id: 'history', label: 'History', icon: History, count: historyCount },
    { id: 'dictionary', label: 'Dictionary', icon: BookOpen, count: dictionaryCount },
    { id: 'snippets', label: 'Snippets', icon: FileText, count: snippetsCount },
    { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
  ];

  const handleNav = (id: ActiveView) => {
    onSelectView(id);
    onCloseMobile();
  };

  const hotkeyLabel = formatHotkeyLabel(hotkeyMode, customHotkey);

  const content = (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#111113] border-r border-zinc-200 dark:border-white/10 p-4">
      <div>
        <div className="flex items-center justify-between px-2 py-2 mb-6">
          <a
            href="#dictate"
            onClick={(e) => {
              e.preventDefault();
              handleNav('dictate');
            }}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 rounded-md"
          >
            <PearlflowLogo size="md" />
          </a>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden rounded-lg p-1.5 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/5 hover:text-zinc-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Studio sections" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                  isActive
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/5 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-white dark:text-zinc-950' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-zinc-500 dark:text-zinc-400">Shortcut</span>
          <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-white dark:bg-[#18181B] px-2 py-0.5 font-mono text-[11px] text-zinc-900 dark:text-zinc-100 whitespace-nowrap truncate max-w-[130px]">
            {hotkeyLabel}
          </kbd>
        </div>
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>Trigger</span>
          <span className="text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
            {CAPTURE_LABELS[captureMode]}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <span>Active Tone</span>
          <span className="text-zinc-900 dark:text-zinc-100 font-medium">
            {TONE_LABELS[activeTone]}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onOpenShortcuts();
            onCloseMobile();
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226]"
        >
          <Keyboard className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
          Open Guide Poster
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-64 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
