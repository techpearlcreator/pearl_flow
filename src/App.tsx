import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Keyboard, Menu, Moon, PictureInPicture2, Sun } from 'lucide-react';
import { DictateCanvas } from './components/DictateCanvas';
import { DictionaryView } from './components/DictionaryView';
import { FloatingCoachTip } from './components/FloatingCoachTip';
import { FloatingDictationBar } from './components/FloatingDictationBar';
import { FloatingSandboxView } from './components/FloatingSandboxView';
import { HistoryView } from './components/HistoryView';
import { NotesView } from './components/NotesView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { ShortcutsGuideModal } from './components/ShortcutsGuideModal';
import { Sidebar } from './components/Sidebar';
import { SnippetsView } from './components/SnippetsView';
import { useDictationEngine, DictationTriggerSource } from './hooks/useDictationEngine';
import type { ActiveAppContext } from './types/desktop';
import {
  ActiveView,
  DictionaryEntry,
  HistoryEntry,
  NoteEntry,
  NoteSegment,
  NoteSpeaker,
  StudioPreferences,
  ToneMode,
  VoiceSnippet,
} from './types/dictation';
import {
  buildWhisperInitialPrompt,
  countWords,
  formatDictationText,
  formatLivePreview,
} from './utils/formatter';
import {
  deriveNoteTitle,
  formatNoteElapsed,
  summarizeTranscriptLocally,
} from './utils/noteSummarizer';
import {
  buildBackupPayload,
  createId,
  DEFAULT_PREFERENCES,
  loadDictionary,
  loadHistory,
  loadNotes,
  loadPreferences,
  loadSmartCoach,
  loadSnippets,
  resetSmartCoach,
  saveDictionary,
  saveHistory,
  saveNotes,
  savePreferences,
  saveSmartCoach,
  saveSnippets,
  SmartCoachState,
  SmartTipId,
  STARTER_DICTIONARY,
  STARTER_SNIPPETS,
  StudioBackupPayload,
} from './utils/storage';

const VIEW_TITLES: Record<ActiveView, string> = {
  dictate: 'Dictate Studio',
  notes: 'Offline Note Taker',
  history: 'Dictation History',
  dictionary: 'Custom Dictionary',
  snippets: 'Voice Snippets',
  settings: 'Settings',
};

export default function App() {
  const [preferences, setPreferences] = useState<StudioPreferences>(loadPreferences);
  const [history, setHistory] = useState<HistoryEntry[]>(loadHistory);
  const [notes, setNotes] = useState<NoteEntry[]>(loadNotes);
  const [dictionary, setDictionary] = useState<DictionaryEntry[]>(loadDictionary);
  const [snippets, setSnippets] = useState<VoiceSnippet[]>(loadSnippets);

  const [isNoteCapture, setIsNoteCapture] = useState(false);
  const isNoteCaptureRef = useRef(false);
  const [noteTitleDraft, setNoteTitleDraft] = useState('');
  const noteTitleDraftRef = useRef('');
  noteTitleDraftRef.current = noteTitleDraft;
  const [noteAudioSource, setNoteAudioSource] = useState<'mic' | 'system-mic'>(() =>
    typeof window !== 'undefined' && window.pearlflowDesktop?.isDesktop ? 'system-mic' : 'mic'
  );
  const noteAudioSourceRef = useRef<'mic' | 'system-mic'>('mic');
  noteAudioSourceRef.current = noteAudioSource;
  const [liveNoteSegments, setLiveNoteSegments] = useState<NoteSegment[]>([]);
  const liveNoteSegmentsRef = useRef<NoteSegment[]>([]);

  const [activeView, setActiveView] = useState<ActiveView>('dictate');
  const [activeTone, setActiveTone] = useState<ToneMode>(() => loadPreferences().defaultTone);
  const [draftText, setDraftText] = useState('');
  const [lastRawDraft, setLastRawDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [shortcutsGuideOpen, setShortcutsGuideOpen] = useState(false);
  const [smartCoach, setSmartCoach] = useState<SmartCoachState>(loadSmartCoach);
  const [activeTip, setActiveTip] = useState<SmartTipId | null>(null);
  const [isFloatingMode, setIsFloatingMode] = useState(false);
  const [hasCustomBarPos, setHasCustomBarPos] = useState(false);

  // Sync theme class and theme-color meta tag
  useEffect(() => {
    const isDark = preferences.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#09090B' : '#FAFAFA');
    }
  }, [preferences.theme]);

  const handleDismissTip = useCallback((tipId: SmartTipId) => {
    setActiveTip((current) => (current === tipId ? null : current));
    setSmartCoach((prev) => {
      if (prev.dismissedTips.includes(tipId)) return prev;
      const next: SmartCoachState = {
        ...prev,
        dismissedTips: [...prev.dismissedTips, tipId],
      };
      saveSmartCoach(next);
      return next;
    });
  }, []);

  const handleCloseGuide = () => {
    setShortcutsGuideOpen(false);
  };

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 2200);
  }, []);

  const copyToClipboard = useCallback(
    async (text: string, label = 'Copied to clipboard') => {
      if (!text.trim()) return;
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        showToast(label);
        window.setTimeout(() => setCopied(false), 1600);
      } catch {
        showToast('Clipboard write blocked by browser');
      }
    },
    [showToast]
  );

  const handleSessionComplete = useCallback(
    (
      rawText: string,
      durationMs: number,
      meta: { triggerSource: DictationTriggerSource; activeApp: ActiveAppContext | null }
    ) => {
      const effectiveTone: ToneMode =
        preferences.autoToneByApp && meta.activeApp && !meta.activeApp.isPearlflow
          ? meta.activeApp.suggestedTone
          : activeTone;

      const formatted = formatDictationText(rawText, {
        toneMode: isNoteCaptureRef.current ? 'clean' : effectiveTone,
        removeFillers: preferences.removeFillers,
        smartRewrite: preferences.smartRewrite,
        language: preferences.language,
        dictionary,
        snippets,
      });

      if (!formatted) return;

      // Save straight to Offline Note Taker when a Note session finishes
      if (isNoteCaptureRef.current) {
        isNoteCaptureRef.current = false;
        setIsNoteCapture(false);
        const capturedSegments = liveNoteSegmentsRef.current;
        liveNoteSegmentsRef.current = [];
        setLiveNoteSegments([]);

        const segmentsToSave: NoteSegment[] =
          capturedSegments.length > 0
            ? capturedSegments
            : [
                {
                  id: createId(),
                  timeLabel: formatNoteElapsed(0),
                  text: formatted,
                  speaker: 'you',
                },
              ];

        const noteBodyText =
          capturedSegments.length > 0
            ? capturedSegments.map((seg) => seg.text).join(' ').trim()
            : formatted;

        const newNote: NoteEntry = {
          id: createId(),
          title: noteTitleDraftRef.current.trim() || deriveNoteTitle(noteBodyText),
          createdAt: Date.now(),
          durationMs,
          audioSource: noteAudioSourceRef.current,
          transcript: noteBodyText,
          segments: segmentsToSave,
          summary: summarizeTranscriptLocally(noteBodyText),
        };
        setNotes((prev) => {
          const next = [newNote, ...prev];
          saveNotes(next);
          return next;
        });
        setNoteTitleDraft('');
        showToast('Note saved with You/Other split');
        return;
      }

      setLastRawDraft((prev) => (prev ? `${prev} ${rawText}` : rawText));
      setDraftText((prev) => {
        if (!prev.trim()) return formatted;
        const separator =
          effectiveTone === 'email' || effectiveTone === 'code' || formatted.includes('\n')
            ? '\n\n'
            : ' ';
        return `${prev.trimEnd()}${separator}${formatted}`;
      });

      const formattedWordCount = countWords(formatted);
      const isExternalDesktopTarget = Boolean(
        window.pearlflowDesktop?.isDesktop &&
          meta.activeApp &&
          !meta.activeApp.isPearlflow
      );

      if (preferences.autoSaveHistory) {
        const entry: HistoryEntry = {
          id: createId(),
          rawText,
          formattedText: formatted,
          toneMode: effectiveTone,
          createdAt: Date.now(),
          durationMs,
          wordCount: formattedWordCount,
          language: preferences.language,
          isPinned: false,
          targetApp:
            meta.activeApp && !meta.activeApp.isPearlflow
              ? meta.activeApp.appName
              : undefined,
        };
        setHistory((prev) => {
          const next = [entry, ...prev];
          saveHistory(next);
          return next;
        });
      }

      if (isExternalDesktopTarget && window.pearlflowDesktop) {
        window.pearlflowDesktop
          .injectDictatedText(formatted, preferences.autoPasteExternal)
          .then((result) => {
            if (result.success) {
              showToast(`Inserted into ${result.targetApp}`);
            } else if (preferences.autoCopyOnStop) {
              copyToClipboard(formatted, result.error || 'Copied to clipboard');
            }
          })
          .catch(() => {
            if (preferences.autoCopyOnStop) {
              copyToClipboard(formatted, 'Dictation copied to clipboard');
            }
          });
      } else if (preferences.autoCopyOnStop) {
        copyToClipboard(formatted, 'Dictation copied to clipboard');
      }

      // Evaluate action-based shortcut & command suggestions
      const usedVoiceCmd =
        /\b(next line|move to next line|new line|new paragraph|next paragraph|comma|period|question mark|exclamation mark|bullet point)\b/i.test(
          rawText
        );
      const usedScratch = /\b(scratch that|undo last)\b/i.test(rawText);

      const prev = smartCoach;
      const next: SmartCoachState = {
        ...prev,
        holdCount: prev.holdCount + (meta.triggerSource === 'hold' ? 1 : 0),
        doubleTapCount: prev.doubleTapCount + (meta.triggerSource === 'double-tap' ? 1 : 0),
        buttonClickCount: prev.buttonClickCount + (meta.triggerSource === 'button' ? 1 : 0),
        totalSessions: prev.totalSessions + 1,
        hasUsedVoiceCommand: prev.hasUsedVoiceCommand || usedVoiceCmd,
        hasUsedScratchThat: prev.hasUsedScratchThat || usedScratch,
      };
      setSmartCoach(next);
      saveSmartCoach(next);

      setActiveTip((currentTip) => {
        // Auto-clear an active tip once the user performs that suggested action
        if (currentTip === 'try-hands-free' && meta.triggerSource === 'double-tap') return null;
        if (currentTip === 'try-hotkey' && meta.triggerSource !== 'button') return null;
        if (currentTip === 'try-voice-commands' && next.hasUsedVoiceCommand) return null;
        if (currentTip === 'try-scratch-that' && next.hasUsedScratchThat) return null;
        if (currentTip) return currentTip;

        // Frequent Hold-to-Talk -> suggest Double-Tap Hands-Free Lock
        if (
          meta.triggerSource === 'hold' &&
          preferences.captureMode === 'smart' &&
          next.doubleTapCount === 0 &&
          (next.holdCount >= 2 || durationMs >= 6000) &&
          !next.dismissedTips.includes('try-hands-free')
        ) {
          return 'try-hands-free';
        }

        // Frequent UI button clicks -> suggest keyboard shortcut
        if (
          meta.triggerSource === 'button' &&
          next.holdCount === 0 &&
          next.doubleTapCount === 0 &&
          next.buttonClickCount >= 2 &&
          !next.dismissedTips.includes('try-hotkey')
        ) {
          return 'try-hotkey';
        }

        // Longer continuous speech without voice punctuation/breaks
        if (
          !next.hasUsedVoiceCommand &&
          formattedWordCount >= 16 &&
          !next.dismissedTips.includes('try-voice-commands')
        ) {
          return 'try-voice-commands';
        }

        // Several sessions without trying floating mode/drag
        if (
          !next.hasUsedFloatingBar &&
          !isFloatingMode &&
          !hasCustomBarPos &&
          next.totalSessions >= 4 &&
          !next.dismissedTips.includes('try-floating-bar')
        ) {
          return 'try-floating-bar';
        }

        return null;
      });
    },
    [
      activeTone,
      copyToClipboard,
      dictionary,
      hasCustomBarPos,
      isFloatingMode,
      preferences.autoCopyOnStop,
      preferences.autoPasteExternal,
      preferences.autoSaveHistory,
      preferences.autoToneByApp,
      preferences.captureMode,
      preferences.language,
      preferences.removeFillers,
      preferences.smartRewrite,
      showToast,
      smartCoach,
      snippets,
    ]
  );

  const handleLiveClause = useCallback(
    (clauseText: string, elapsedMs: number, speaker: NoteSpeaker, originalText?: string) => {
      if (!isNoteCaptureRef.current) return;
      const formattedClause = formatLivePreview(clauseText, {
        toneMode: 'clean',
        removeFillers: preferences.removeFillers,
        smartRewrite: preferences.smartRewrite,
        language: preferences.language,
        dictionary,
        snippets,
      });
      if (!formattedClause.trim()) return;
      const seg: NoteSegment = {
        id: createId(),
        timeLabel: formatNoteElapsed(elapsedMs),
        text: formattedClause.trim(),
        ...(originalText && originalText.trim() ? { originalText: originalText.trim() } : {}),
        speaker,
      };
      liveNoteSegmentsRef.current = [...liveNoteSegmentsRef.current, seg];
      setLiveNoteSegments(liveNoteSegmentsRef.current);
    },
    [dictionary, preferences.language, preferences.removeFillers, preferences.smartRewrite, snippets]
  );

  const whisperInitialPrompt = useMemo(
    () => buildWhisperInitialPrompt(dictionary),
    [dictionary]
  );

  const engine = useDictationEngine({
    language: preferences.language,
    selectedDeviceId: preferences.selectedDeviceId,
    hotkeyMode: preferences.hotkeyMode,
    customHotkey: preferences.customHotkey,
    captureMode: preferences.captureMode,
    whisperModel: preferences.whisperModel,
    dualEngineLive: preferences.dualEngineLive,
    bilingualNotes: preferences.bilingualNotes,
    warmMicEnabled: preferences.warmMicEnabled,
    soundCuesEnabled: preferences.soundCuesEnabled,
    noiseSuppressionMode: preferences.noiseSuppressionMode,
    initialPrompt: whisperInitialPrompt,
    onLiveClause: handleLiveClause,
    onSessionComplete: handleSessionComplete,
  });

  useEffect(() => {
    if (!engine.isRecording && !engine.isProcessing && isNoteCaptureRef.current) {
      isNoteCaptureRef.current = false;
      setIsNoteCapture(false);
    }
  }, [engine.isProcessing, engine.isRecording]);

  // Sync preferences with Electron main process (global hotkey, overlay, Whisper model)
  useEffect(() => {
    const desktop = window.pearlflowDesktop;
    if (!desktop?.isDesktop) return;
    desktop
      .syncPreferences({
        hotkeyMode: preferences.hotkeyMode,
        customHotkey: preferences.customHotkey,
        captureMode: preferences.captureMode,
        language: preferences.language,
        autoPasteExternal: preferences.autoPasteExternal,
        autoToneByApp: preferences.autoToneByApp,
        showOverlayAlways: preferences.showOverlayAlways,
        whisperModel: preferences.whisperModel,
        dualEngineLive: preferences.dualEngineLive,
        warmMicEnabled: preferences.warmMicEnabled,
        soundCuesEnabled: preferences.soundCuesEnabled,
        noiseSuppressionMode: preferences.noiseSuppressionMode,
      })
      .catch(() => undefined);
  }, [
    preferences.autoPasteExternal,
    preferences.autoToneByApp,
    preferences.captureMode,
    preferences.customHotkey,
    preferences.dualEngineLive,
    preferences.hotkeyMode,
    preferences.language,
    preferences.noiseSuppressionMode,
    preferences.showOverlayAlways,
    preferences.soundCuesEnabled,
    preferences.warmMicEnabled,
    preferences.whisperModel,
  ]);

  useEffect(() => {
    if (engine.isHandsFreeLocked) {
      setActiveTip((current) => (current === 'try-hands-free' ? null : current));
      setSmartCoach((prev) => {
        if (prev.doubleTapCount > 0) return prev;
        const next: SmartCoachState = { ...prev, doubleTapCount: 1 };
        saveSmartCoach(next);
        return next;
      });
    }
  }, [engine.isHandsFreeLocked]);

  useEffect(() => {
    if (isFloatingMode || hasCustomBarPos) {
      setActiveTip((current) => (current === 'try-floating-bar' ? null : current));
      setSmartCoach((prev) => {
        if (prev.hasUsedFloatingBar) return prev;
        const next: SmartCoachState = { ...prev, hasUsedFloatingBar: true };
        saveSmartCoach(next);
        return next;
      });
    }
  }, [hasCustomBarPos, isFloatingMode]);

  const effectiveOverlayTone: ToneMode =
    preferences.autoToneByApp && engine.activeApp && !engine.activeApp.isPearlflow
      ? engine.activeApp.suggestedTone
      : activeTone;

  const committedPreviewText = useMemo(() => {
    const raw = engine.sessionRawText.trim();
    if (!raw) return '';
    return formatLivePreview(raw, {
      toneMode: effectiveOverlayTone,
      removeFillers: preferences.removeFillers,
      smartRewrite: preferences.smartRewrite,
      language: preferences.language,
      dictionary,
      snippets,
    });
  }, [
    dictionary,
    effectiveOverlayTone,
    engine.sessionRawText,
    preferences.language,
    preferences.removeFillers,
    preferences.smartRewrite,
    snippets,
  ]);

  const interimPreviewText = useMemo(() => {
    const raw = engine.interimText.trim();
    if (!raw) return '';
    return formatLivePreview(raw, {
      toneMode: effectiveOverlayTone,
      removeFillers: preferences.removeFillers,
      smartRewrite: preferences.smartRewrite,
      language: preferences.language,
      dictionary,
      snippets,
    });
  }, [
    dictionary,
    effectiveOverlayTone,
    engine.interimText,
    preferences.language,
    preferences.removeFillers,
    preferences.smartRewrite,
    snippets,
  ]);

  const livePreviewText = useMemo(() => {
    const combinedRaw = [engine.sessionRawText.trim(), engine.interimText.trim()]
      .filter(Boolean)
      .join(' ');
    if (!combinedRaw) return '';
    return formatLivePreview(combinedRaw, {
      toneMode: effectiveOverlayTone,
      removeFillers: preferences.removeFillers,
      smartRewrite: preferences.smartRewrite,
      language: preferences.language,
      dictionary,
      snippets,
    });
  }, [
    dictionary,
    effectiveOverlayTone,
    engine.interimText,
    engine.sessionRawText,
    preferences.language,
    preferences.removeFillers,
    preferences.smartRewrite,
    snippets,
  ]);

  const handleToggleNoteCapture = useCallback(() => {
    if (isNoteCaptureRef.current && engine.isRecording) {
      engine.stopRecording();
      return;
    }
    if (engine.isRecording) return;
    liveNoteSegmentsRef.current = [];
    setLiveNoteSegments([]);
    isNoteCaptureRef.current = true;
    setIsNoteCapture(true);
    engine.startNoteCapture(noteAudioSourceRef.current === 'system-mic');
  }, [engine]);

  // Push live state to non-stealing Electron overlay window
  useEffect(() => {
    const desktop = window.pearlflowDesktop;
    if (!desktop?.isDesktop) return;
    desktop.pushOverlayState({
      isRecording: engine.isRecording,
      isProcessing: engine.isProcessing,
      isHandsFreeLocked: engine.isHandsFreeLocked,
      isNoteRecording: isNoteCapture && engine.isRecording,
      elapsedMs: engine.elapsedMs,
      waveformBars: engine.waveformBars,
      livePreviewText,
      committedPreviewText,
      interimPreviewText,
      lastToast: toastMessage,
      activeApp: engine.activeApp,
      activeTone: effectiveOverlayTone,
      theme: preferences.theme,
      hotkeyMode: preferences.hotkeyMode,
      customHotkey: preferences.customHotkey,
      captureMode: preferences.captureMode,
      whisperStatus: engine.whisperStatus,
    });
  }, [
    effectiveOverlayTone,
    engine.activeApp,
    engine.elapsedMs,
    engine.isHandsFreeLocked,
    engine.isProcessing,
    engine.isRecording,
    engine.waveformBars,
    engine.whisperStatus,
    committedPreviewText,
    interimPreviewText,
    isNoteCapture,
    livePreviewText,
    preferences.captureMode,
    preferences.customHotkey,
    preferences.dualEngineLive,
    preferences.hotkeyMode,
    preferences.theme,
    toastMessage,
  ]);

  // Listen for actions triggered from the non-stealing Desktop Overlay buttons
  useEffect(() => {
    const desktop = window.pearlflowDesktop;
    if (!desktop?.isDesktop) return;
    return desktop.onOverlayAction((action) => {
      if (action === 'cancel-recording') {
        engine.cancelRecording();
      } else if (action === 'toggle-note-capture') {
        handleToggleNoteCapture();
      } else if (action === 'open-notes') {
        setActiveView('notes');
      } else if (action === 'cycle-tone') {
        const order: ToneMode[] = ['clean', 'email', 'chat', 'code'];
        const next = order[(order.indexOf(activeTone) + 1) % order.length];
        setActiveTone(next);
        setPreferences((prev) => {
          const updated = { ...prev, defaultTone: next };
          savePreferences(updated);
          return updated;
        });
      } else if (action === 'hide-overlay') {
        setPreferences((prev) => {
          const updated = { ...prev, showOverlayAlways: false };
          savePreferences(updated);
          return updated;
        });
      }
    });
  }, [activeTone, engine, handleToggleNoteCapture]);

  const handleToggleFloatingMode = useCallback(() => {
    setIsFloatingMode((prev) => {
      const next = !prev;
      if (next) {
        setMobileMenuOpen(false);
      }
      return next;
    });
  }, []);

  const handlePiPBlocked = useCallback(() => {
    setIsFloatingMode(true);
    setMobileMenuOpen(false);
    showToast('Floating Bar active — open in a new tab or install app to pop out over windows');
  }, [showToast]);

  const handleUpdatePreferences = (patch: Partial<StudioPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  };

  const handleToggleTheme = () => {
    handleUpdatePreferences({
      theme: preferences.theme === 'dark' ? 'light' : 'dark',
    });
  };

  const handleToneChange = (tone: ToneMode) => {
    setActiveTone(tone);
    handleUpdatePreferences({ defaultTone: tone });
    if (lastRawDraft.trim()) {
      const reformatted = formatDictationText(lastRawDraft, {
        toneMode: tone,
        removeFillers: preferences.removeFillers,
        smartRewrite: preferences.smartRewrite,
        language: preferences.language,
        dictionary,
        snippets,
      });
      setDraftText(reformatted);
    }
  };

  const handleReformatDraft = () => {
    const source = lastRawDraft.trim() || draftText.trim();
    if (!source) return;
    const reformatted = formatDictationText(source, {
      toneMode: activeTone,
      removeFillers: preferences.removeFillers,
      smartRewrite: preferences.smartRewrite,
      language: preferences.language,
      dictionary,
      snippets,
    });
    setDraftText(reformatted);
    showToast(`Reformatted as ${activeTone}`);
  };

  const handleSaveManualToHistory = () => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const entry: HistoryEntry = {
      id: createId(),
      rawText: lastRawDraft || trimmed,
      formattedText: trimmed,
      toneMode: activeTone,
      createdAt: Date.now(),
      durationMs: 1000,
      wordCount: countWords(trimmed),
      language: preferences.language,
      isPinned: false,
    };
    const next = [entry, ...history];
    setHistory(next);
    saveHistory(next);
    showToast('Saved to history');
  };

  const handleClearDraft = () => {
    const hadDictatedText = Boolean(draftText.trim() && lastRawDraft.trim());
    setDraftText('');
    setLastRawDraft('');
    if (
      hadDictatedText &&
      !smartCoach.hasUsedScratchThat &&
      !smartCoach.dismissedTips.includes('try-scratch-that')
    ) {
      setActiveTip((current) => current ?? 'try-scratch-that');
    }
  };

  // History actions
  const handleTogglePin = (id: string) => {
    const next = history.map((item) =>
      item.id === id ? { ...item, isPinned: !item.isPinned } : item
    );
    setHistory(next);
    saveHistory(next);
  };

  const handleDeleteHistory = (id: string) => {
    const next = history.filter((item) => item.id !== id);
    setHistory(next);
    saveHistory(next);
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveHistory([]);
    showToast('History cleared');
  };

  // Dictionary actions
  const handleAddDictionary = (spokenTerm: string, replacement: string) => {
    const next: DictionaryEntry[] = [
      { id: createId(), spokenTerm, replacement, isEnabled: true },
      ...dictionary,
    ];
    setDictionary(next);
    saveDictionary(next);
  };

  const handleToggleDictionary = (id: string) => {
    const next = dictionary.map((item) =>
      item.id === id ? { ...item, isEnabled: !item.isEnabled } : item
    );
    setDictionary(next);
    saveDictionary(next);
  };

  const handleDeleteDictionary = (id: string) => {
    const next = dictionary.filter((item) => item.id !== id);
    setDictionary(next);
    saveDictionary(next);
  };

  const handleLoadStarterDictionary = () => {
    const next: DictionaryEntry[] = STARTER_DICTIONARY.map((item) => ({
      ...item,
      id: createId(),
    }));
    setDictionary(next);
    saveDictionary(next);
  };

  // Snippets actions
  const handleAddSnippet = (triggerPhrase: string, expansionText: string) => {
    const next: VoiceSnippet[] = [
      { id: createId(), triggerPhrase, expansionText, isEnabled: true },
      ...snippets,
    ];
    setSnippets(next);
    saveSnippets(next);
  };

  const handleToggleSnippet = (id: string) => {
    const next = snippets.map((item) =>
      item.id === id ? { ...item, isEnabled: !item.isEnabled } : item
    );
    setSnippets(next);
    saveSnippets(next);
  };

  const handleDeleteSnippet = (id: string) => {
    const next = snippets.filter((item) => item.id !== id);
    setSnippets(next);
    saveSnippets(next);
  };

  const handleLoadStarterSnippets = () => {
    const next: VoiceSnippet[] = STARTER_SNIPPETS.map((item) => ({
      ...item,
      id: createId(),
    }));
    setSnippets(next);
    saveSnippets(next);
  };

  // Backup actions
  const handleExportBackup = () => {
    const payload = buildBackupPayload(preferences, dictionary, snippets, history);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pearlflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  };

  const handleImportBackup = (jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<StudioBackupPayload>;
      if (parsed.version !== 1) return false;
      if (parsed.preferences) {
        const merged = {
          ...DEFAULT_PREFERENCES,
          ...parsed.preferences,
          customHotkey: {
            ...DEFAULT_PREFERENCES.customHotkey,
            ...(parsed.preferences.customHotkey ?? {}),
          },
        };
        setPreferences(merged);
        savePreferences(merged);
      }
      if (Array.isArray(parsed.dictionary)) {
        setDictionary(parsed.dictionary);
        saveDictionary(parsed.dictionary);
      }
      if (Array.isArray(parsed.snippets)) {
        setSnippets(parsed.snippets);
        saveSnippets(parsed.snippets);
      }
      if (Array.isArray(parsed.history)) {
        setHistory(parsed.history);
        saveHistory(parsed.history);
      }
      return true;
    } catch {
      return false;
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-zinc-900 dark:bg-[#09090B] dark:text-zinc-100 flex transition-colors duration-150">
      {!isFloatingMode && (
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          notesCount={notes.length}
          historyCount={history.length}
          dictionaryCount={dictionary.length}
          snippetsCount={snippets.length}
          hotkeyMode={preferences.hotkeyMode}
          customHotkey={preferences.customHotkey}
          captureMode={preferences.captureMode}
          activeTone={activeTone}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onOpenShortcuts={() => setShortcutsGuideOpen(true)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Studio Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-8 border-b border-zinc-200 dark:border-white/10 bg-[#FAFAFA]/90 dark:bg-[#09090B]/90 px-6 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            {!isFloatingMode && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-2 text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}
            <div className="flex items-center gap-2 text-sm whitespace-nowrap shrink-0">
              <span className="text-zinc-500 hidden sm:inline">Pearlflow</span>
              <span className="text-zinc-400 dark:text-zinc-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-sm font-semibold text-zinc-900 dark:text-white">
                {isFloatingMode ? 'Floating Bar' : VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleFloatingMode}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isFloatingMode
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                  : 'border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-[#222226]'
              }`}
            >
              <PictureInPicture2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isFloatingMode ? 'Exit Float' : 'Float Bar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsGuideOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-[#222226] whitespace-nowrap shrink-0"
            >
              <Keyboard className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
              <span>Guide</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${preferences.theme === 'dark' ? 'Light' : 'Dark'} theme`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#18181B] px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors hover:bg-zinc-50 dark:hover:bg-[#222226] whitespace-nowrap shrink-0"
            >
              {preferences.theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-zinc-700" aria-hidden="true" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            <PWAInstallButton />
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 px-6 py-6 sm:px-8 sm:py-8">
          {isFloatingMode ? (
            <FloatingSandboxView
              draftText={draftText}
              onDraftChange={(val) => {
                setDraftText(val);
                setLastRawDraft(val);
              }}
              activeTone={activeTone}
              onToneChange={handleToneChange}
              hotkeyMode={preferences.hotkeyMode}
              customHotkey={preferences.customHotkey}
              captureMode={preferences.captureMode}
              isRecording={engine.isRecording}
              isProcessing={engine.isProcessing}
              isHandsFreeLocked={engine.isHandsFreeLocked}
              livePreviewText={livePreviewText}
              committedPreviewText={committedPreviewText}
              interimPreviewText={interimPreviewText}
              copied={copied}
              onCopy={() => copyToClipboard(draftText)}
              onClear={handleClearDraft}
              onExitFloatingMode={() => setIsFloatingMode(false)}
            />
          ) : (
            <>
              {activeView === 'dictate' && (
                <DictateCanvas
                  draftText={draftText}
                  onDraftChange={(val) => {
                    setDraftText(val);
                    setLastRawDraft(val);
                  }}
                  toneMode={activeTone}
                  onToneChange={handleToneChange}
                  removeFillers={preferences.removeFillers}
                  onToggleFillers={() =>
                    handleUpdatePreferences({ removeFillers: !preferences.removeFillers })
                  }
                  dictionary={dictionary}
                  snippets={snippets}
                  language={preferences.language}
                  isDesktop={engine.isDesktop}
                  isRecording={engine.isRecording}
                  isProcessing={engine.isProcessing}
                  isHandsFreeLocked={engine.isHandsFreeLocked}
                  isSupported={engine.isSupported}
                  sessionRawText={engine.sessionRawText}
                  interimText={engine.interimText}
                  activeApp={engine.activeApp}
                  whisperStatus={engine.whisperStatus}
                  onInitWhisper={() => engine.initWhisperModel(preferences.whisperModel)}
                  error={engine.error}
                  onClearError={engine.clearError}
                  copied={copied}
                  onCopy={() => copyToClipboard(draftText)}
                  onSaveToHistory={handleSaveManualToHistory}
                  onClearDraft={handleClearDraft}
                  onReformatDraft={handleReformatDraft}
                />
              )}

              {activeView === 'notes' && (
                <NotesView
                  notes={notes}
                  isDesktop={engine.isDesktop}
                  isNoteRecording={isNoteCapture && engine.isRecording}
                  isProcessing={engine.isProcessing}
                  elapsedMs={engine.elapsedMs}
                  liveSegments={liveNoteSegments}
                  liveSessionRawText={engine.sessionRawText}
                  liveInterimText={engine.interimText}
                  noteTitleDraft={noteTitleDraft}
                  audioSource={noteAudioSource}
                  language={preferences.language}
                  bilingualNotes={preferences.bilingualNotes}
                  onToggleBilingualNotes={(enabled) =>
                    handleUpdatePreferences({ bilingualNotes: enabled })
                  }
                  onChangeTitleDraft={setNoteTitleDraft}
                  onChangeAudioSource={setNoteAudioSource}
                  onStartNoteCapture={handleToggleNoteCapture}
                  onStopNoteCapture={handleToggleNoteCapture}
                  onDeleteNote={(id) => {
                    const next = notes.filter((n) => n.id !== id);
                    setNotes(next);
                    saveNotes(next);
                  }}
                  onCopyText={copyToClipboard}
                />
              )}

              {activeView === 'history' && (
                <HistoryView
                  entries={history}
                  onCopyEntry={(entry) => copyToClipboard(entry.formattedText)}
                  onLoadEntry={(entry) => {
                    setDraftText(entry.formattedText);
                    setLastRawDraft(entry.rawText);
                    setActiveTone(entry.toneMode);
                    setActiveView('dictate');
                  }}
                  onTogglePin={handleTogglePin}
                  onDeleteEntry={handleDeleteHistory}
                  onClearAll={handleClearHistory}
                  onStartDictating={() => setActiveView('dictate')}
                />
              )}

              {activeView === 'dictionary' && (
                <DictionaryView
                  entries={dictionary}
                  onAddEntry={handleAddDictionary}
                  onToggleEntry={handleToggleDictionary}
                  onDeleteEntry={handleDeleteDictionary}
                  onLoadStarters={handleLoadStarterDictionary}
                />
              )}

              {activeView === 'snippets' && (
                <SnippetsView
                  snippets={snippets}
                  onAddSnippet={handleAddSnippet}
                  onToggleSnippet={handleToggleSnippet}
                  onDeleteSnippet={handleDeleteSnippet}
                  onLoadStarters={handleLoadStarterSnippets}
                />
              )}

              {activeView === 'settings' && (
                <SettingsView
                  preferences={preferences}
                  onUpdatePreferences={handleUpdatePreferences}
                  audioDevices={engine.audioDevices}
                  onRefreshDevices={engine.refreshDevices}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  isDesktop={engine.isDesktop}
                  whisperStatus={engine.whisperStatus}
                  onInitWhisper={(modelId) =>
                    engine.initWhisperModel(modelId ?? preferences.whisperModel)
                  }
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Action-Based Wispr-Style Just-in-Time Tip */}
      {!isFloatingMode && !hasCustomBarPos && (activeView === 'dictate' || engine.isRecording) && (
        <FloatingCoachTip
          activeTip={activeTip}
          isRecording={engine.isRecording}
          isHandsFreeLocked={engine.isHandsFreeLocked}
          hotkeyMode={preferences.hotkeyMode}
          customHotkey={preferences.customHotkey}
          captureMode={preferences.captureMode}
          onDismissTip={handleDismissTip}
          onTryFloatingBar={() => setIsFloatingMode(true)}
        />
      )}

      {/* Draggable Floating Dictation Bar (Web mode, or Desktop when native overlay is hidden) */}
      {(!engine.isDesktop || !preferences.showOverlayAlways) && (
        <FloatingDictationBar
          isRecording={engine.isRecording}
          isProcessing={engine.isProcessing}
          isNoteRecording={isNoteCapture && engine.isRecording}
          isHandsFreeLocked={engine.isHandsFreeLocked}
          elapsedMs={engine.elapsedMs}
          waveformBars={engine.waveformBars}
          hotkeyMode={preferences.hotkeyMode}
          customHotkey={preferences.customHotkey}
          captureMode={preferences.captureMode}
          activeTone={activeTone}
          theme={preferences.theme}
          livePreviewText={livePreviewText}
          committedPreviewText={committedPreviewText}
          interimPreviewText={interimPreviewText}
          draftText={draftText}
          copied={copied}
          isFloatingMode={isFloatingMode}
          onToggleRecording={engine.toggleRecording}
          onToggleNoteCapture={handleToggleNoteCapture}
          onOpenNotes={() => setActiveView('notes')}
          onCancelRecording={engine.cancelRecording}
          onToneChange={handleToneChange}
          onCopyDraft={() => copyToClipboard(draftText)}
          onPiPBlocked={handlePiPBlocked}
          onCustomPositionChange={setHasCustomBarPos}
        />
      )}

      <ShortcutsGuideModal
        open={shortcutsGuideOpen}
        onClose={handleCloseGuide}
        hotkeyMode={preferences.hotkeyMode}
        customHotkey={preferences.customHotkey}
        captureMode={preferences.captureMode}
        onOpenSettings={() => setActiveView('settings')}
        onReplayTips={() => {
          setSmartCoach(resetSmartCoach());
          setActiveTip(null);
          showToast('Smart action tips reset');
        }}
      />

      <OfflineIndicator />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-6 z-40 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-white dark:bg-[#111113] px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 shadow-xl"
        >
          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
