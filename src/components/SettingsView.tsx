import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Cpu, Download, Keyboard, Loader2, Moon, RefreshCw, Sun, Upload } from 'lucide-react';
import type { WhisperModelId, WhisperStatus } from '../types/desktop';
import {
  AudioDeviceOption,
  CaptureMode,
  CustomHotkey,
  HotkeyOption,
  StudioPreferences,
  ThemeMode,
} from '../types/dictation';

interface SettingsViewProps {
  preferences: StudioPreferences;
  onUpdatePreferences: (patch: Partial<StudioPreferences>) => void;
  audioDevices: AudioDeviceOption[];
  onRefreshDevices: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => boolean;
  isDesktop: boolean;
  whisperStatus: WhisperStatus;
  onInitWhisper: (modelId?: WhisperModelId) => void;
}

const WHISPER_MODELS: Array<{ id: WhisperModelId; label: string; note: string }> = [
  {
    id: 'onnx-community/whisper-base.en',
    label: 'Whisper Base (English, ~75 MB) — Recommended',
    note: 'Best balance of speed and accuracy for English dictation.',
  },
  {
    id: 'onnx-community/whisper-small.en',
    label: 'Whisper Small (English, ~245 MB) — Best Accuracy',
    note: 'Significantly higher accuracy for accents, fast speech, and technical terms.',
  },
  {
    id: 'onnx-community/whisper-tiny.en',
    label: 'Whisper Tiny (English, ~40 MB) — Fastest',
    note: 'Ultra-lightweight model for older CPUs.',
  },
  {
    id: 'onnx-community/whisper-base',
    label: 'Whisper Base (Multilingual, ~78 MB)',
    note: 'Balanced offline multilingual model (90+ languages).',
  },
  {
    id: 'onnx-community/whisper-small',
    label: 'Whisper Small (Multilingual, ~250 MB)',
    note: 'High-accuracy offline multilingual model.',
  },
  {
    id: 'onnx-community/whisper-tiny',
    label: 'Whisper Tiny (Multilingual, ~42 MB)',
    note: 'Fastest offline multilingual model.',
  },
];

const LANGUAGES = [
  { code: 'en-US', label: 'English (United States)' },
  { code: 'en-GB', label: 'English (United Kingdom)' },
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-AU', label: 'English (Australia)' },
  { code: 'es-ES', label: 'Spanish (Spain)' },
  { code: 'fr-FR', label: 'French (France)' },
  { code: 'de-DE', label: 'German (Germany)' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
  { code: 'ja-JP', label: 'Japanese' },
  { code: 'ta-IN', label: 'Tamil / Tanglish → English (Offline)' },
];

function formatRecordedKey(e: KeyboardEvent): CustomHotkey | null {
  if (
    [
      'ShiftLeft',
      'ShiftRight',
      'ControlLeft',
      'ControlRight',
      'AltLeft',
      'AltRight',
      'MetaLeft',
      'MetaRight',
      'Escape',
    ].includes(e.code)
  ) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.metaKey) parts.push('Cmd');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  const keyDisplay =
    e.code === 'Space'
      ? 'Space'
      : e.code.startsWith('Key')
      ? e.code.slice(3)
      : e.code.startsWith('Digit')
      ? e.code.slice(5)
      : e.code;

  parts.push(keyDisplay);

  return {
    code: e.code,
    alt: e.altKey,
    ctrl: e.ctrlKey,
    shift: e.shiftKey,
    meta: e.metaKey,
    label: parts.join(' + '),
  };
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  onUpdatePreferences,
  audioDevices,
  onRefreshDevices,
  onExportBackup,
  onImportBackup,
  isDesktop,
  whisperStatus,
  onInitWhisper,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isRecordingKey, setIsRecordingKey] = useState(false);

  useEffect(() => {
    if (!isRecordingKey) return;

    const handleCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setIsRecordingKey(false);
        return;
      }
      const recorded = formatRecordedKey(e);
      if (recorded) {
        onUpdatePreferences({
          hotkeyMode: 'custom',
          customHotkey: recorded,
        });
        setIsRecordingKey(false);
      }
    };

    window.addEventListener('keydown', handleCapture, true);
    return () => window.removeEventListener('keydown', handleCapture, true);
  }, [isRecordingKey, onUpdatePreferences]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = onImportBackup(text);
      setImportStatus(
        ok ? 'Backup imported successfully.' : 'Invalid backup file format.'
      );
    } catch {
      setImportStatus('Could not read the selected file.');
    }
    e.target.value = '';
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 pb-36">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Studio Settings</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Configure appearance, microphone, shortcut workflow, and local backups.
        </p>
      </div>

      {/* Appearance Theme */}
      <section className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">Appearance Theme</h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Switch between Obsidian Dark and crisp Light Workspace.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-1">
            {(['dark', 'light'] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onUpdatePreferences({ theme: mode })}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  preferences.theme === mode
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {mode === 'dark' ? (
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{mode === 'dark' ? 'Dark' : 'Light'}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Audio & Language */}
      <section className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
          Audio & Speech Recognition
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="mic-select" className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                Input Microphone
              </label>
              <button
                type="button"
                onClick={onRefreshDevices}
                className="inline-flex items-center gap-1 text-xs text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Refresh
              </button>
            </div>
            <select
              id="mic-select"
              value={preferences.selectedDeviceId}
              onChange={(e) => onUpdatePreferences({ selectedDeviceId: e.target.value })}
              className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
            >
              <option value="">System Default Microphone</option>
              {audioDevices.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lang-select" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
              Dictation Language
            </label>
            <select
              id="lang-select"
              value={preferences.language}
              onChange={(e) => {
                const nextLang = e.target.value;
                const patch: Partial<StudioPreferences> = { language: nextLang };
                if (nextLang.toLowerCase().startsWith('ta') && preferences.whisperModel.endsWith('.en')) {
                  const multilingualModel: WhisperModelId =
                    preferences.whisperModel === 'onnx-community/whisper-tiny.en'
                      ? 'onnx-community/whisper-tiny'
                      : 'onnx-community/whisper-small';
                  patch.whisperModel = multilingualModel;
                  onUpdatePreferences(patch);
                  if (isDesktop) onInitWhisper(multilingualModel);
                  return;
                }
                onUpdatePreferences(patch);
              }}
              className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
            {preferences.language.toLowerCase().startsWith('ta') && (
              <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                100% Offline Tamil / Tanglish → English translation active (Whisper Small multilingual recommended).
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Shortcut & Trigger Mode */}
      <section className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 space-y-4">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
          Keyboard Shortcut & Trigger
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label htmlFor="hotkey-select" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Dictation Shortcut Key
            </label>
            <select
              id="hotkey-select"
              value={preferences.hotkeyMode}
              onChange={(e) =>
                onUpdatePreferences({ hotkeyMode: e.target.value as HotkeyOption })
              }
              className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
            >
              <option value="right-alt">Right Alt (Recommended · Zero Spacebar)</option>
              <option value="ctrl-shift-d">Ctrl / Cmd + Shift + D</option>
              <option value="f8">F8 (Single key)</option>
              <option value="ctrl-space">Ctrl + Space</option>
              <option value="ctrl-shift-space">Ctrl / Cmd + Shift + Space</option>
              <option value="space">
                {isDesktop ? 'Spacebar (Pearlflow Studio only)' : 'Spacebar (outside text fields)'}
              </option>
              <option value="alt-space">Alt + Space</option>
              <option value="custom">
                Custom ({preferences.customHotkey.label})
              </option>
            </select>

            <button
              type="button"
              onClick={() => setIsRecordingKey((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isRecordingKey
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                  : 'border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#18181B]'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
              {isRecordingKey
                ? 'Press any key or combo now (Esc to cancel)...'
                : `Record Custom Shortcut (${preferences.customHotkey.label})`}
            </button>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Trigger Behavior
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-1">
              {(
                [
                  { id: 'smart', label: 'Hold + 2×Tap' },
                  { id: 'hold', label: 'Hold Only' },
                  { id: 'toggle', label: 'Toggle' },
                ] as Array<{ id: CaptureMode; label: string }>
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdatePreferences({ captureMode: mode.id })}
                  className={`rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    preferences.captureMode === mode.id
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Hold + 2×Tap lets you hold for quick notes or double-tap to lock hands-free dictation.
            </p>
          </div>
        </div>
      </section>

      {/* Automation Preferences */}
      <section className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] divide-y divide-zinc-200 dark:divide-white/10">
        <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-white">
              Auto-copy formatted text on stop
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Copies your cleaned transcript to the clipboard as soon as dictation ends.
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.autoCopyOnStop}
            onChange={(e) => onUpdatePreferences({ autoCopyOnStop: e.target.checked })}
            className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-white">
              Auto-save sessions to History
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Stores each dictation entry locally so you can search or copy past transcripts later.
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.autoSaveHistory}
            onChange={(e) => onUpdatePreferences({ autoSaveHistory: e.target.checked })}
            className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-white">Remove verbal fillers</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Strips hesitation words such as “um”, “uh”, and “you know” locally.
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.removeFillers}
            onChange={(e) => onUpdatePreferences({ removeFillers: e.target.checked })}
            className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
          />
        </label>

        <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-white">
              Smart offline self-correction rewrite
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
              Automatically cleans spoken course corrections (“wait no”, “make that”, “Tuesday, actually Thursday”) and stutters on-device.
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.smartRewrite}
            onChange={(e) => onUpdatePreferences({ smartRewrite: e.target.checked })}
            className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
          />
        </label>
      </section>

      {/* Desktop Mode & Offline Whisper */}
      {isDesktop && (
        <section className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] divide-y divide-zinc-200 dark:divide-white/10">
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                  Offline Whisper Engine (100% Free & Local)
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Runs locally on your CPU via ONNX — no paid API keys or cloud plan needed.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {whisperStatus.state === 'ready' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Model Ready
                  </span>
                ) : whisperStatus.state === 'downloading' || whisperStatus.state === 'loading' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 dark:bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {whisperStatus.progress}%
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInitWhisper(preferences.whisperModel)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {whisperStatus.isCached ? 'Load Model' : 'Download Model'}
                  </button>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="whisper-model-select" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                Offline ONNX CPU Model
              </label>
              <select
                id="whisper-model-select"
                value={preferences.whisperModel}
                onChange={(e) => {
                  const modelId = e.target.value as WhisperModelId;
                  onUpdatePreferences({ whisperModel: modelId });
                  onInitWhisper(modelId);
                }}
                className="w-full rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-3 py-2 text-sm text-zinc-900 dark:text-white focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
              >
                {WHISPER_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
                {WHISPER_MODELS.find((m) => m.id === preferences.whisperModel)?.note}
              </p>
            </div>

            <label className="flex items-center justify-between gap-4 pt-2 border-t border-zinc-200/80 dark:border-white/10 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-white">
                  Ultra-Fast Tiny Live Preview (Dual-Engine)
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Off (Recommended): Uses your selected model above for exact live words matching the final output. On: Streams faster Tiny drafts while speaking, then refines on pause/stop.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.dualEngineLive}
                onChange={(e) => onUpdatePreferences({ dualEngineLive: e.target.checked })}
                className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 pt-2 border-t border-zinc-200/80 dark:border-white/10 cursor-pointer">
              <div>
                <p className="text-xs font-medium text-zinc-900 dark:text-white">
                  Bilingual Notes (English + Original Tamil/Tanglish)
                </p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-0.5">
                  When using Tamil / Tanglish in Note Taker, also saves the original spoken phrase below each translated English line.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.bilingualNotes}
                onChange={(e) => onUpdatePreferences({ bilingualNotes: e.target.checked })}
                className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded shrink-0"
              />
            </label>
          </div>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-white">
                Auto-paste into focused external app (Ctrl+V / Cmd+V)
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Saves your previous clipboard, injects dictated text directly into Antigravity, Slack, Gmail, or any app, then restores your old clipboard.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.autoPasteExternal}
              onChange={(e) => onUpdatePreferences({ autoPasteExternal: e.target.checked })}
              className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-white">
                Auto-detect active app & smart tone
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Automatically selects Email tone in Gmail/Outlook, Chat tone in Slack/Discord/WhatsApp, Code in Terminals, and Clean in Antigravity/Docs.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.autoToneByApp}
              onChange={(e) => onUpdatePreferences({ autoToneByApp: e.target.checked })}
              className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-white">
                Keep floating pill always on top
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Non-focusable overlay stays visible above all apps without stealing your cursor. Turn off to show it only while dictating.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.showOverlayAlways}
              onChange={(e) => onUpdatePreferences({ showOverlayAlways: e.target.checked })}
              className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-white">
                Warm mic pre-roll buffer (Instant voice capture)
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Keeps a 350 ms AudioWorklet pre-buffer ready in memory so pressing your dictation shortcut starts recording immediately without clipping the start of your speech.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.warmMicEnabled}
              onChange={(e) => onUpdatePreferences({ warmMicEnabled: e.target.checked })}
              className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-white">
                Audio start &amp; stop chimes
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Plays a subtle crisp chime when recording starts and stops so you know immediately when to speak.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.soundCuesEnabled}
              onChange={(e) => onUpdatePreferences({ soundCuesEnabled: e.target.checked })}
              className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-5 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-white">
                Aggressive noise suppression (Noisy rooms only)
              </p>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                Leave OFF in quiet rooms for clearest close-range dictation; turn ON if you have loud background fans or street noise.
              </p>
            </div>
            <input
              type="checkbox"
              checked={preferences.noiseSuppressionMode}
              onChange={(e) => onUpdatePreferences({ noiseSuppressionMode: e.target.checked })}
              className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100 rounded"
            />
          </label>
        </section>
      )}

      {/* Local Data Backup */}
      <section className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Local Backup & Portability
          </h3>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">
            All data lives locally on this device. Export a JSON snapshot anytime to move your dictionary, snippets, and history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#18181B] px-4 py-2 text-xs font-medium text-zinc-800 dark:text-white transition-colors hover:bg-zinc-100 dark:hover:bg-[#222226] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON Backup
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-100 dark:hover:bg-[#18181B] whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {importStatus && <p className="text-xs text-zinc-700 dark:text-zinc-300">{importStatus}</p>}
      </section>
    </div>
  );
};
