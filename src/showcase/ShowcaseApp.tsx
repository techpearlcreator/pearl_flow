import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  ArrowRight,
  Check,
  ClipboardCheck,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  Keyboard,
  Layers,
  Mail,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Terminal,
  Volume2,
  Zap,
} from 'lucide-react';
import { PearlflowLogo } from '../components/PearlflowLogo';
import { DictionaryEntry, ToneMode } from '../types/dictation';
import { formatDictationText } from '../utils/formatter';
import { playDictationStartCue, playDictationStopCue } from '../utils/soundCues';
import { STARTER_DICTIONARY, STARTER_SNIPPETS } from '../utils/storage';
import { AcousticCanvas } from './AcousticCanvas';
import { SpotlightCard } from './SpotlightCard';

type SimAppId = 'antigravity' | 'gmail' | 'slack' | 'terminal';
type DownloadFlavor = 'installer' | 'portable';
type PipelineStage = 'idle' | 'listening' | 'context' | 'pasted';

interface SimAppPreset {
  id: SimAppId;
  name: string;
  windowTitle: string;
  tone: ToneMode;
  icon: React.ComponentType<{ className?: string }>;
  sampleRaw: string;
  placeholder: string;
}

const SIM_APPS: SimAppPreset[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    windowTitle: 'Antigravity — Agent Composer',
    tone: 'clean',
    icon: Sparkles,
    sampleRaw:
      'um hey pearl flow comma inspect the type script auth module and uh fix the refresh token bug scratch that fix the token rotation race condition next line run unit tests',
    placeholder: 'Ask Antigravity to build, refactor, or debug...',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    windowTitle: 'Gmail — New Message',
    tone: 'email',
    icon: Mail,
    sampleRaw:
      'hi sarah comma um i reviewed the github pull request for next js and postgress migrations period looks clean and ready to ship best regards alex',
    placeholder: 'Write your email...',
  },
  {
    id: 'slack',
    name: 'Slack',
    windowTitle: 'Slack — #engineering',
    tone: 'chat',
    icon: MessageSquare,
    sampleRaw:
      'hey team uh just pushed the pearl flow desktop build comma give it a quick spin when you have a minute',
    placeholder: 'Message #engineering...',
  },
  {
    id: 'terminal',
    name: 'Terminal',
    windowTitle: 'Windows Terminal — PowerShell',
    tone: 'code',
    icon: Terminal,
    sampleRaw:
      'const camel case user profile equals open paren close paren arrow function open brace next line return snake case api key semicolon close brace',
    placeholder: 'PS D:\\Pearl flow> ...',
  },
];

const VOICE_COMMAND_CHIPS = [
  { label: '+ comma', snippet: 'comma' },
  { label: '+ next line', snippet: 'next line' },
  { label: '+ scratch that', snippet: 'scratch that' },
  { label: '+ camel case', snippet: 'camel case auth token' },
  { label: '+ pearl flow', snippet: 'pearl flow' },
];

const OS_PILLARS = [
  {
    num: '01',
    icon: Keyboard,
    title: 'System-Wide Keyboard Hook',
    detail: 'SetWindowsHookEx / CGEventTap · uiohook-napi',
    description:
      'Detects Hold-to-Talk, Double-Tap Hands-Free Lock, and Esc Cancel globally across every desktop window—even when browsers are closed.',
  },
  {
    num: '02',
    icon: Layers,
    title: 'Non-Stealing Floating Pill',
    detail: 'focusable: false · showInactive() · Click-through',
    description:
      'Floats above full-screen apps with transparent click-through edges so your cursor stays blinking inside your active text box.',
  },
  {
    num: '03',
    icon: Sparkles,
    title: 'Active App Context & Auto-Tone',
    detail: 'GetForegroundWindow / osascript',
    description:
      'Reads the foreground window title and process at keypress to switch automatically between Clean, Email, Chat, and Code formatting.',
  },
  {
    num: '04',
    icon: ClipboardCheck,
    title: 'Auto-Paste & Clipboard Restore',
    detail: 'Win32 SendInput Ctrl+V · CGEventPost Cmd+V',
    description:
      'Snapshots your previous clipboard, injects formatted text straight into the focused field, and restores your original clipboard 220 ms later.',
  },
];

const SPEECH_ENGINES = [
  {
    name: 'Whisper Tiny (ONNX)',
    badge: '~40 MB · Fastest',
    metric: 'ONNX CPU · Ultra-Low Latency',
    detail:
      'Lightweight 39M-parameter model for older laptops and instant replies, paired with 450 ms AudioWorklet warm pre-roll and 80 Hz high-pass filtering.',
    privacy: '100% offline on your CPU',
  },
  {
    name: 'Whisper Base (ONNX)',
    badge: '~75 MB · Recommended',
    metric: 'ONNX CPU · Balanced Speed & Accuracy',
    detail:
      'Default Pearlflow model combining fast CPU inference with crisp punctuation, filler stripping, and 16x auto-gain normalization for laptop mics.',
    privacy: '100% offline on your CPU',
  },
  {
    name: 'Whisper Small (ONNX)',
    badge: '~245 MB · Best Accuracy',
    metric: 'ONNX CPU · High-Precision Model',
    detail:
      '244M-parameter ONNX model built for accents, fast conversational speech, and technical vocabulary without any cloud calls or paid plans.',
    privacy: '100% offline on your CPU',
  },
];

const DEMO_DICTIONARY: DictionaryEntry[] = STARTER_DICTIONARY.map((item, idx) => ({
  ...item,
  id: `demo-dict-${idx}`,
}));

const DEMO_SNIPPETS = STARTER_SNIPPETS.map((item, idx) => ({
  ...item,
  id: `demo-snip-${idx}`,
}));

const IDLE_BARS = Array.from({ length: 24 }, () => 0.14);
const GITHUB_REPO_URL = 'https://github.com/techpearlcreator/pearl_flow';
const RELEASE_BASE_URL = `${GITHUB_REPO_URL}/releases/latest/download`;

const DOWNLOAD_FILES: Record<
  DownloadFlavor,
  { label: string; fileName: string; releaseAsset: string; size: string; note: string }
> = {
  installer: {
    label: 'Windows Installer',
    fileName: 'Pearlflow Setup 1.0.0.exe',
    releaseAsset: 'Pearlflow-Setup-1.0.0.exe',
    size: '~241 MB',
    note: 'Standard NSIS installer with Start Menu & Desktop shortcuts (Windows 10/11 x64).',
  },
  portable: {
    label: 'Windows Portable',
    fileName: 'Pearlflow 1.0.0.exe',
    releaseAsset: 'Pearlflow-1.0.0.exe',
    size: '~932 MB',
    note: 'Single standalone executable — launch directly from any folder or USB drive.',
  },
};

const BRAND_CHARS = 'Pearlflow'.split('');

const AnimatedPearlflowName: React.FC<{ replayKey: number; className?: string }> = ({
  replayKey,
  className = '',
}) => {
  return (
    <span
      key={replayKey}
      className={`inline-flex items-baseline font-display font-semibold tracking-tight ${className}`}
    >
      {BRAND_CHARS.map((char, idx) => (
        <motion.span
          key={`${idx}-${char}`}
          initial={{ opacity: 0, x: -5, y: 2 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{
            duration: 0.28,
            delay: 0.08 + idx * 0.07,
            ease: [0.22, 1, 0.36, 1],
          }}
          className={idx >= 5 ? 'text-zinc-500 dark:text-zinc-400' : 'text-zinc-950 dark:text-white'}
        >
          {char}
        </motion.span>
      ))}
      <motion.span
        initial={{ opacity: 0, x: -72, rotate: 0, scale: 0.7 }}
        animate={{ opacity: 1, x: 0, rotate: 720, scale: [0.8, 1.35, 1] }}
        transition={{
          x: { duration: 0.9, ease: [0.42, 0, 0.58, 1] },
          rotate: { duration: 0.9, ease: [0.42, 0, 0.58, 1] },
          scale: { duration: 0.35, delay: 0.78, ease: [0.34, 1.56, 0.64, 1] },
          opacity: { duration: 0.2 },
        }}
        className="ml-0.5 inline-block h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-emerald-500"
        aria-hidden="true"
      />
    </span>
  );
};

export const ShowcaseApp: React.FC = () => {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [logoReplayKey, setLogoReplayKey] = useState(0);
  const [selectedFlavor, setSelectedFlavor] = useState<DownloadFlavor>('installer');
  const [downloadToast, setDownloadToast] = useState<string | null>(null);

  // Interactive simulator state
  const [selectedAppId, setSelectedAppId] = useState<SimAppId>('antigravity');
  const [rawTranscript, setRawTranscript] = useState<string>(SIM_APPS[0].sampleRaw);
  const [autoToneEnabled, setAutoToneEnabled] = useState(true);
  const [manualTone, setManualTone] = useState<ToneMode>('clean');
  const [removeFillers, setRemoveFillers] = useState(true);
  const [useDictionary, setUseDictionary] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [isSimListening, setIsSimListening] = useState(false);
  const [useLiveMic, setUseLiveMic] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [streamedWordCount, setStreamedWordCount] = useState(0);
  const [simBars, setSimBars] = useState<number[]>(IDLE_BARS);
  const [pipelineStage, setPipelineStage] = useState<PipelineStage>('idle');
  const [appOutputs, setAppOutputs] = useState<Record<SimAppId, string>>({
    antigravity: '',
    gmail: '',
    slack: '',
    terminal: '',
  });
  const [pillToast, setPillToast] = useState<string | null>(null);

  const simTimerRef = useRef<number | null>(null);
  const barTimerRef = useRef<number | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const liveMicCtxRef = useRef<AudioContext | null>(null);

  // Scroll progress
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  });

  // Subtle 3D tilt for desktop mockup
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const springTiltX = useSpring(tiltX, { stiffness: 160, damping: 20 });
  const springTiltY = useSpring(tiltY, { stiffness: 160, damping: 20 });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const activeApp = useMemo(
    () => SIM_APPS.find((a) => a.id === selectedAppId) ?? SIM_APPS[0],
    [selectedAppId]
  );

  const effectiveTone: ToneMode = autoToneEnabled ? activeApp.tone : manualTone;

  const rawWords = useMemo(
    () => rawTranscript.trim().split(/\s+/).filter(Boolean),
    [rawTranscript]
  );

  const liveStreamText = useMemo(() => {
    if (!isSimListening) return '';
    return rawWords.slice(0, streamedWordCount).join(' ');
  }, [isSimListening, rawWords, streamedWordCount]);

  const formattedResult = useMemo(() => {
    return formatDictationText(rawTranscript, {
      toneMode: effectiveTone,
      removeFillers,
      dictionary: useDictionary ? DEMO_DICTIONARY : [],
      snippets: DEMO_SNIPPETS,
    });
  }, [effectiveTone, rawTranscript, removeFillers, useDictionary]);

  const canvasEnergy = useMemo(() => {
    if (!isSimListening) return 0.08;
    const avg = simBars.reduce((acc, v) => acc + v, 0) / simBars.length;
    return Math.min(1, avg * 1.25);
  }, [isSimListening, simBars]);

  const stopLiveMic = useCallback(() => {
    if (liveMicStreamRef.current) {
      liveMicStreamRef.current.getTracks().forEach((t) => t.stop());
      liveMicStreamRef.current = null;
    }
    if (liveMicCtxRef.current) {
      liveMicCtxRef.current.close().catch(() => undefined);
      liveMicCtxRef.current = null;
    }
  }, []);

  const stopSimulation = useCallback(
    (commit = true) => {
      if (simTimerRef.current !== null) {
        window.clearInterval(simTimerRef.current);
        simTimerRef.current = null;
      }
      if (barTimerRef.current !== null) {
        window.clearInterval(barTimerRef.current);
        barTimerRef.current = null;
      }
      stopLiveMic();
      setIsSimListening(false);
      setSimBars(IDLE_BARS);

      if (soundEnabled && commit) {
        playDictationStopCue();
      }

      if (commit && formattedResult) {
        setPipelineStage('context');
        window.setTimeout(() => {
          setAppOutputs((prev) => ({
            ...prev,
            [selectedAppId]: formattedResult,
          }));
          setPipelineStage('pasted');
          const msg = `Inserted into ${activeApp.name} · Clipboard restored`;
          setPillToast(msg);
          window.setTimeout(() => {
            setPillToast((curr) => (curr === msg ? null : curr));
            setPipelineStage((stage) => (stage === 'pasted' ? 'idle' : stage));
          }, 3000);
        }, 180);
      } else {
        setPipelineStage('idle');
      }
    },
    [activeApp.name, formattedResult, selectedAppId, soundEnabled, stopLiveMic]
  );

  const startSimulation = useCallback(async () => {
    if (isSimListening) return;
    setMicError(null);
    setPillToast(null);
    setStreamedWordCount(1);
    setIsSimListening(true);
    setPipelineStage('listening');

    if (soundEnabled) {
      playDictationStartCue();
    }

    simTimerRef.current = window.setInterval(() => {
      setStreamedWordCount((count) => {
        if (count >= rawWords.length) return count;
        return count + 1;
      });
    }, 90);

    if (useLiveMic && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        liveMicStreamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') await ctx.resume();
        liveMicCtxRef.current = ctx;

        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        barTimerRef.current = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          const step = Math.max(1, Math.floor(data.length / 24));
          setSimBars(
            Array.from({ length: 24 }, (_, idx) => {
              const v = data[Math.min(data.length - 1, idx * step)] / 255;
              const center = 1 - Math.abs(idx - 11.5) / 14;
              return Math.max(0.14, Math.min(1, v * (0.75 + center * 0.6)));
            })
          );
        }, 55);
        return;
      } catch {
        setMicError('Mic blocked — running preset waveform simulation instead.');
      }
    }

    barTimerRef.current = window.setInterval(() => {
      setSimBars(
        Array.from({ length: 24 }, (_, idx) => {
          const center = 1 - Math.abs(idx - 11.5) / 14;
          return Math.max(0.16, Math.min(1, (0.25 + Math.random() * 0.75) * center));
        })
      );
    }, 75);
  }, [isSimListening, rawWords.length, soundEnabled, useLiveMic]);

  // Auto-stop only when NOT using live mic (live mic stays open until user clicks Stop)
  useEffect(() => {
    if (
      isSimListening &&
      !useLiveMic &&
      streamedWordCount >= rawWords.length &&
      rawWords.length > 0
    ) {
      const doneTimeout = window.setTimeout(() => stopSimulation(true), 320);
      return () => window.clearTimeout(doneTimeout);
    }
  }, [isSimListening, rawWords.length, stopSimulation, streamedWordCount, useLiveMic]);

  // Hold Space anywhere outside inputs to test Hold-to-Talk right on the website
  useEffect(() => {
    const isEditable = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || isEditable(e.target)) return;
      if (document.activeElement instanceof HTMLButtonElement) return;
      e.preventDefault();
      if (!isSimListening) startSimulation();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isEditable(e.target)) return;
      if (isSimListening) {
        e.preventDefault();
        stopSimulation(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isSimListening, startSimulation, stopSimulation]);

  useEffect(() => {
    return () => {
      if (simTimerRef.current !== null) window.clearInterval(simTimerRef.current);
      if (barTimerRef.current !== null) window.clearInterval(barTimerRef.current);
      stopLiveMic();
    };
  }, [stopLiveMic]);

  const handleSelectApp = (app: SimAppPreset) => {
    if (isSimListening) stopSimulation(false);
    setSelectedAppId(app.id);
    setRawTranscript(app.sampleRaw);
    setPillToast(null);
    setPipelineStage('idle');
  };

  const handleAppendCommand = (snippet: string) => {
    setRawTranscript((prev) => `${prev.trim()} ${snippet}`.trim());
  };

  const handleMockupPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    tiltX.set(-ny * 3.5);
    tiltY.set(nx * 3.5);
  };

  const handleMockupPointerLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  const isLocalHost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname);

  const activeDownload = DOWNLOAD_FILES[selectedFlavor];
  const downloadHref = isLocalHost
    ? `/downloads/${encodeURIComponent(activeDownload.fileName)}`
    : `${RELEASE_BASE_URL}/${activeDownload.releaseAsset}`;
  const studioHref = isLocalHost ? './index.html' : './studio.html';

  const handleTriggerDownload = () => {
    setDownloadToast(
      isLocalHost
        ? `Downloading ${activeDownload.fileName} directly from your local build...`
        : `Downloading ${activeDownload.releaseAsset} from GitHub Releases...`
    );
    window.setTimeout(() => setDownloadToast(null), 3800);
  };

  return (
    <div className="min-h-screen bg-[#F3F4F6] text-zinc-900 dark:bg-[#09090B] dark:text-zinc-100 transition-colors duration-200 overflow-x-hidden">
      {/* Scroll Progress Hairline */}
      <motion.div
        style={{ scaleX: smoothProgress }}
        className="fixed top-0 left-0 right-0 z-30 h-[2px] origin-left bg-gradient-to-r from-zinc-400 via-emerald-500 to-zinc-200 dark:from-zinc-600 dark:via-emerald-400 dark:to-white"
      />

      {/* Floating Glass Navbar */}
      <header className="sticky top-0 z-40 bg-[#F3F4F6]/85 dark:bg-[#09090B]/75 backdrop-blur-xl">
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3.5">
          {/* Large square brand logo badge touching the top edge of the screen (noww.in style) */}
          <div className="w-[116px] sm:w-[136px] h-9 shrink-0">
            <motion.a
              href="#top"
              aria-label="Pearlflow — Home"
              onMouseEnter={() => setLogoReplayKey((k) => k + 1)}
              whileHover={{ y: 2 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="group absolute top-0 left-6 z-50 flex h-[112px] w-[112px] sm:h-[132px] sm:w-[132px] flex-col items-center justify-center gap-2 rounded-t-none rounded-b-2xl border border-t-0 border-zinc-200/90 border-b-2 border-b-emerald-500/75 dark:border-white/15 dark:border-b dark:border-b-white/15 bg-white dark:bg-[#141417] p-3 shadow-[0_14px_34px_-10px_rgba(9,9,11,0.18)] dark:shadow-2xl dark:shadow-black/70 hover:border-emerald-500/50 dark:hover:border-white/30 focus-visible:outline-none"
            >
              <svg
                viewBox="0 0 64 64"
                fill="none"
                aria-hidden="true"
                className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl shrink-0 shadow-sm"
              >
                <defs>
                  <radialGradient id="showcaseOrbLarge" cx="38%" cy="32%" r="65%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#E4E4E7" />
                    <stop offset="100%" stopColor="#A1A1AA" />
                  </radialGradient>
                </defs>
                <rect width="64" height="64" rx="15" fill="#111113" />
                <rect
                  x="1"
                  y="1"
                  width="62"
                  height="62"
                  rx="14"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1.5"
                />
                <rect x="12" y="27" width="3.5" height="10" rx="1.75" fill="#71717A" />
                <rect x="18.5" y="20" width="3.5" height="24" rx="1.75" fill="#D4D4D8" />
                <circle cx="32" cy="32" r="8" fill="url(#showcaseOrbLarge)" />
                <circle cx="32" cy="32" r="11.5" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                <rect x="42" y="20" width="3.5" height="24" rx="1.75" fill="#D4D4D8" />
                <rect x="48.5" y="27" width="3.5" height="10" rx="1.75" fill="#71717A" />
              </svg>
              <AnimatedPearlflowName
                replayKey={logoReplayKey}
                className="text-sm sm:text-base leading-none"
              />
            </motion.a>
          </div>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <a href="#simulator" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Interactive Studio
            </a>
            <a href="#architecture" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              OS Architecture
            </a>
            <a href="#engines" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              ONNX Models
            </a>
            <a href="#download" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Download
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="inline-flex items-center justify-center rounded-lg border border-zinc-200 dark:border-white/12 bg-white/80 dark:bg-[#18181B]/90 p-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#222226] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-zinc-700" />
              )}
            </button>

            <a
              href={studioHref}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-white/12 bg-white/80 dark:bg-[#18181B]/90 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#222226] transition-colors"
            >
              <span>Web Studio</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <a
              href="#download"
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download .exe</span>
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Stage with Live Acoustic Canvas */}
        <section className="relative overflow-hidden border-b border-zinc-200/90 dark:border-white/10 bg-[radial-gradient(ellipse_85%_60%_at_50%_-10%,rgba(16,185,129,0.11),transparent)] dark:bg-none">
          <AcousticCanvas energy={canvasEnergy} active={isSimListening} theme={theme} />

          {/* Subtle architectural dot grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.18]"
            style={{
              backgroundImage:
                theme === 'dark'
                  ? 'radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)'
                  : 'radial-gradient(rgba(24,24,27,0.14) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
              maskImage: 'radial-gradient(ellipse 75% 65% at 50% 40%, #000 40%, transparent 100%)',
            }}
          />

          <div className="relative z-10 mx-auto max-w-6xl px-6 pt-24 pb-14 sm:pt-28 sm:pb-20">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto max-w-3xl text-center space-y-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 dark:border-white/15 bg-emerald-50/95 dark:bg-[#111113]/85 px-3.5 py-1 text-xs font-mono text-emerald-800 dark:text-zinc-300 backdrop-blur-md shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>v1.0.0 Desktop · Free &amp; 100% Offline · Windows &amp; macOS</span>
              </div>

              <h1 className="font-display text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white sm:text-6xl lg:text-[4.25rem] leading-[1.05]">
                Speak anywhere.
                <br />
                <span className="bg-gradient-to-r from-zinc-950 via-emerald-700 to-emerald-500 dark:from-white dark:via-zinc-200 dark:to-zinc-500 bg-clip-text text-transparent">
                  Type everywhere.
                </span>
              </h1>

              <p className="mx-auto max-w-2xl text-base sm:text-lg text-zinc-700 dark:text-zinc-400 leading-relaxed">
                Pearlflow brings fast, system-wide desktop voice dictation with zero subscription.
                Hold{' '}
                <kbd className="rounded border border-zinc-300 dark:border-white/20 bg-white dark:bg-[#18181B] px-1.5 py-0.5 font-mono text-xs text-zinc-900 dark:text-zinc-100 shadow-xs">
                  Ctrl + Space
                </kbd>{' '}
                in Antigravity, Gmail, Slack, or Terminal—speak naturally, and release to paste
                formatted text straight into your cursor.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <motion.a
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  href={downloadHref}
                  download={activeDownload.fileName}
                  onClick={handleTriggerDownload}
                  className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 dark:bg-zinc-100 px-6 py-3.5 text-sm font-semibold text-white dark:text-zinc-950 shadow-[0_12px_28px_-6px_rgba(16,185,129,0.32)] dark:shadow-white/5 hover:bg-zinc-800 dark:hover:bg-white transition-colors"
                >
                  <Download className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
                  <span>Download Windows .exe ({activeDownload.size})</span>
                </motion.a>

                <motion.a
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  href="#simulator"
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-300/90 dark:border-white/15 bg-white dark:bg-[#111113]/85 px-5 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-200 shadow-sm dark:shadow-none backdrop-blur-md hover:border-emerald-500/40 dark:hover:bg-[#18181B] transition-colors"
                >
                  <span>Try Live Simulator</span>
                  <ArrowRight className="h-4 w-4" />
                </motion.a>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-1 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-transparent px-2.5 py-1 border border-zinc-200/80 dark:border-0 shadow-2xs dark:shadow-none">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-500" />
                  Local Whisper ONNX ($0)
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-transparent px-2.5 py-1 border border-zinc-200/80 dark:border-0 shadow-2xs dark:shadow-none">
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  450 ms AudioWorklet Pre-Roll
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-transparent px-2.5 py-1 border border-zinc-200/80 dark:border-0 shadow-2xs dark:shadow-none">
                  <Code2 className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-400" />
                  Non-Stealing Always-On-Top Pill
                </span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Interactive Desktop Workflow Simulator */}
        <section id="simulator" className="mx-auto max-w-6xl px-6 py-16">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="rounded-3xl border border-zinc-200/95 dark:border-white/10 bg-white dark:bg-[#111113] p-5 sm:p-8 shadow-[0_2px_8px_rgba(9,9,11,0.04),0_22px_50px_-14px_rgba(9,9,11,0.12)] dark:shadow-sm space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-xl">
                <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Interactive Studio Sandbox
                </span>
                <h2 className="text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
                  See every OS trick work together
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Switch target apps, click voice command chips, or hold{' '}
                  <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-[#FAFAFA] dark:bg-[#09090B] px-1.5 py-0.5 font-mono text-[11px]">
                    Space
                  </kbd>{' '}
                  to see Pearlflow format and inject directly into the focused window.
                </p>
              </div>

              {/* Target App Switcher with Shared-Layout Sliding Pill */}
              <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-1">
                {SIM_APPS.map((app) => {
                  const Icon = app.icon;
                  const active = app.id === selectedAppId;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => handleSelectApp(app)}
                      className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'text-white dark:text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sim-app-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-zinc-900 dark:bg-zinc-100"
                        />
                      )}
                      <Icon className="relative z-10 h-3.5 w-3.5" />
                      <span className="relative z-10">{app.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Spoken Input, Command Chips & Rule Toggles */}
              <div className="lg:col-span-5 space-y-4 rounded-2xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sim-raw-input"
                    className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Spoken Raw Transcript
                  </label>
                  <button
                    type="button"
                    onClick={() => setRawTranscript(activeApp.sampleRaw)}
                    className="text-[11px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                  >
                    Reset sample
                  </button>
                </div>

                <textarea
                  id="sim-raw-input"
                  rows={4}
                  value={rawTranscript}
                  onChange={(e) => setRawTranscript(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-3 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
                />

                {/* Clickable Voice Command Chips */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    Click to inject spoken command:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {VOICE_COMMAND_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => handleAppendCommand(chip.snippet)}
                        className="rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] px-2.5 py-1 font-mono text-[11px] text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-zinc-200 dark:border-white/10 text-xs">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      Auto-Tone by Active App ({activeApp.tone})
                    </span>
                    <input
                      type="checkbox"
                      checked={autoToneEnabled}
                      onChange={(e) => setAutoToneEnabled(e.target.checked)}
                      className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>

                  {!autoToneEnabled && (
                    <div className="grid grid-cols-4 gap-1 rounded-lg border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-1">
                      {(['clean', 'email', 'chat', 'code'] as ToneMode[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setManualTone(t)}
                          className={`rounded py-1 text-[11px] font-medium capitalize transition-colors ${
                            manualTone === t
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}

                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      Strip Verbal Fillers (um, uh)
                    </span>
                    <input
                      type="checkbox"
                      checked={removeFillers}
                      onChange={(e) => setRemoveFillers(e.target.checked)}
                      className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      Custom Dictionary (Pearlflow, Next.js, PostgreSQL)
                    </span>
                    <input
                      type="checkbox"
                      checked={useDictionary}
                      onChange={(e) => setUseDictionary(e.target.checked)}
                      className="h-4 w-4 accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setUseLiveMic((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        useLiveMic
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {useLiveMic ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
                      <span>{useLiveMic ? 'Live Mic Waveform: On' : 'Use Real Mic Waveform'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#111113] px-2.5 py-1.5 text-[11px] text-zinc-600 dark:text-zinc-400"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{soundEnabled ? 'Chimes On' : 'Muted'}</span>
                    </button>
                  </div>

                  {micError && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">{micError}</p>
                  )}
                </div>
              </div>

              {/* Right Column: 3D-Tilt Desktop Window Mockup + Animated Non-Stealing Pill */}
              <div className="lg:col-span-7 flex flex-col gap-3" style={{ perspective: 1200 }}>
                <motion.div
                  onPointerMove={handleMockupPointerMove}
                  onPointerLeave={handleMockupPointerLeave}
                  style={{ rotateX: springTiltX, rotateY: springTiltY }}
                  className="flex-1 flex flex-col justify-between rounded-2xl border border-zinc-200 dark:border-white/12 bg-[#FAFAFA] dark:bg-[#09090B] overflow-hidden shadow-xl"
                >
                  {/* Window Title Bar */}
                  <div className="flex items-center justify-between border-b border-zinc-200 dark:border-white/10 bg-white dark:bg-[#141417] px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="ml-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {activeApp.windowTitle}
                      </span>
                    </div>
                    <span className="rounded-md bg-zinc-100 dark:bg-white/10 px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      Auto-Tone: {effectiveTone}
                    </span>
                  </div>

                  {/* Focused Text Field */}
                  <div className="p-5 flex-1 min-h-[210px] flex flex-col justify-between gap-4">
                    <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-4 min-h-[130px] text-sm leading-relaxed text-zinc-800 dark:text-zinc-100 whitespace-pre-wrap">
                      <AnimatePresence mode="wait">
                        {appOutputs[selectedAppId] ? (
                          <motion.span
                            key={`${selectedAppId}-${appOutputs[selectedAppId]}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2 }}
                            className={effectiveTone === 'code' ? 'font-mono text-xs' : ''}
                          >
                            {appOutputs[selectedAppId]}
                          </motion.span>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">
                            {activeApp.placeholder}
                          </span>
                        )}
                      </AnimatePresence>
                      <span className="inline-block w-0.5 h-4 ml-0.5 align-middle bg-emerald-500 animate-pulse" />
                    </div>

                    {/* Non-Stealing Overlay Pill */}
                    <div className="space-y-2">
                      <AnimatePresence>
                        {(isSimListening || pillToast) && (
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.98 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="rounded-xl border border-zinc-200 dark:border-white/15 bg-white/95 dark:bg-[#141417]/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur-md"
                          >
                            {isSimListening ? (
                              <div className="space-y-0.5">
                                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                  Listening · Target → {activeApp.name}
                                </span>
                                <p className="text-zinc-700 dark:text-zinc-200 line-clamp-2">
                                  {useLiveMic
                                    ? 'Live microphone active — click Release & Paste when finished...'
                                    : liveStreamText || '...'}
                                </p>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-medium">
                                <Check className="h-3.5 w-3.5 shrink-0" />
                                <span>{pillToast}</span>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-white/15 bg-white dark:bg-[#141417] px-3 py-2 shadow-xl">
                        <button
                          type="button"
                          onClick={() =>
                            isSimListening ? stopSimulation(true) : startSimulation()
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            isSimListening
                              ? 'bg-red-600 text-white hover:bg-red-500'
                              : 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white'
                          }`}
                        >
                          {isSimListening ? (
                            <>
                              <Square className="h-3 w-3 fill-current" />
                              <span>Release &amp; Paste</span>
                            </>
                          ) : (
                            <>
                              <Mic className="h-3.5 w-3.5" />
                              <span>Simulate Dictation</span>
                            </>
                          )}
                        </button>

                        <div className="flex flex-1 items-center justify-center gap-0.5 h-6 overflow-hidden">
                          {simBars.map((lvl, idx) => (
                            <span
                              key={idx}
                              style={{ transform: `scaleY(${lvl})` }}
                              className={`h-5 w-1 rounded-full origin-center transition-transform duration-75 ${
                                isSimListening
                                  ? 'bg-emerald-500 dark:bg-emerald-400'
                                  : 'bg-zinc-300 dark:bg-zinc-700'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="hidden sm:flex items-center gap-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-[#FAFAFA] dark:bg-[#09090B] px-1.5 py-0.5 text-zinc-800 dark:text-zinc-200">
                            Ctrl + Space
                          </kbd>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>

                {/* Live 3-Step OS Pipeline Status */}
                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  {[
                    { id: 'listening', label: '1. Hook + 450ms Audio' },
                    { id: 'context', label: `2. Context (${activeApp.name})` },
                    { id: 'pasted', label: '3. Ctrl+V + Restore' },
                  ].map((step) => {
                    const active =
                      pipelineStage === step.id ||
                      (pipelineStage === 'pasted' && step.id !== 'listening');
                    return (
                      <div
                        key={step.id}
                        className={`rounded-lg border px-2.5 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {step.label}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        {/* 4 OS-Level Tricks Spotlight Bento Grid */}
        <section id="architecture" className="mx-auto max-w-6xl px-6 py-14">
          <div className="max-w-2xl space-y-2 mb-8">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Native Desktop Architecture
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
              Four OS-level tricks under the hood
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Built with Electron, prebuilt N-API hooks, and direct Win32/macOS bindings so
              dictation works inside every app—not just a browser tab.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {OS_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <SpotlightCard key={pillar.num} delay={idx * 0.06} className="p-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 dark:border-white/10 bg-emerald-50/85 dark:bg-[#09090B] text-emerald-700 dark:text-zinc-200">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-xs text-zinc-400">{pillar.num}</span>
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                        {pillar.title}
                      </h3>
                      <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {pillar.detail}
                      </p>
                    </div>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </section>

        {/* Offline ONNX CPU Models */}
        <section id="engines" className="mx-auto max-w-6xl px-6 py-12">
          <div className="max-w-2xl space-y-2 mb-8">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              100% Offline ONNX Runtime
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
              Runs locally on your CPU. Zero cloud dependency.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SPEECH_ENGINES.map((engine, idx) => (
              <SpotlightCard key={engine.name} delay={idx * 0.06} className="p-6">
                <div className="flex h-full flex-col justify-between space-y-5">
                  <div className="space-y-2.5">
                    <span className="inline-block rounded-full border border-emerald-500/25 dark:border-white/12 bg-emerald-50/90 dark:bg-[#09090B] px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-800 dark:text-zinc-300">
                      {engine.badge}
                    </span>
                    <h3 className="text-base font-semibold text-zinc-950 dark:text-white">
                      {engine.name}
                    </h3>
                    <p className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                      {engine.metric}
                    </p>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {engine.detail}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 border-t border-zinc-200 dark:border-white/10 pt-3 text-xs text-zinc-500 dark:text-zinc-400">
                    <Cpu className="h-3.5 w-3.5 shrink-0" />
                    <span>{engine.privacy}</span>
                  </div>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </section>

        {/* Download Hub */}
        <section id="download" className="mx-auto max-w-6xl px-6 py-16">
          <SpotlightCard className="p-6 sm:p-10">
            <div className="space-y-8">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Download Pearlflow Desktop
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
                    Ready for Windows 10 &amp; 11
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Choose the standard Windows installer or zero-install portable `.exe`. Completely
                    free, no subscription or account needed.
                  </p>
                </div>

                {/* Shared-Layout Flavor Switcher */}
                <div className="inline-flex rounded-xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-1 self-start">
                  {(['installer', 'portable'] as DownloadFlavor[]).map((flavor) => {
                    const active = selectedFlavor === flavor;
                    return (
                      <button
                        key={flavor}
                        type="button"
                        onClick={() => setSelectedFlavor(flavor)}
                        className={`relative rounded-lg px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'text-white dark:text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="download-flavor-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-zinc-900 dark:bg-zinc-100"
                          />
                        )}
                        <span className="relative z-10">
                          {flavor === 'installer' ? 'Installer (.exe)' : 'Portable (.exe)'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-200 dark:border-white/10 bg-[#FAFAFA] dark:bg-[#09090B] p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {activeDownload.fileName}
                    </span>
                    <span className="rounded bg-zinc-200/80 dark:bg-white/10 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                      {activeDownload.size}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">{activeDownload.note}</p>
                </div>

                <motion.a
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  href={downloadHref}
                  download={activeDownload.fileName}
                  onClick={handleTriggerDownload}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-950 dark:bg-zinc-100 px-5 py-3 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-white transition-colors whitespace-nowrap shrink-0 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.3)] dark:shadow-md"
                >
                  <Download className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
                  <span>
                    Download {selectedFlavor === 'installer' ? 'Setup .exe' : 'Portable .exe'}
                  </span>
                </motion.a>
              </div>

              <AnimatePresence>
                {downloadToast && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    <span>{downloadToast}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-zinc-200 dark:border-white/10 text-xs text-zinc-600 dark:text-zinc-400">
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-semibold">
                    01. Run the .exe
                  </span>
                  <p className="mt-1">
                    If Windows SmartScreen prompts on an unsigned local build, click More info → Run anyway.
                  </p>
                </div>
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-semibold">
                    02. Load ONNX Model
                  </span>
                  <p className="mt-1">
                    Download your preferred Offline Whisper ONNX model once (~75 MB Base or ~245 MB Small) in Settings.
                  </p>
                </div>
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-semibold">
                    03. Hold Ctrl + Space
                  </span>
                  <p className="mt-1">
                    Dictate inside Antigravity, Gmail, Slack, or Notepad and release to paste automatically.
                  </p>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </section>

        <section id="faq" className="mx-auto max-w-6xl px-6 pb-16">
          <div className="mb-6">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">
              FAQ · Quick Answers
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white mt-1">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SpotlightCard className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 shadow-sm dark:shadow-none">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Is Pearlflow really 100% offline and free?
              </h3>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Yes. Pearlflow runs local ONNX Whisper models directly on your CPU with zero API keys,
                subscriptions, or cloud audio uploads.
              </p>
            </SpotlightCard>

            <SpotlightCard className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 shadow-sm dark:shadow-none">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                How do I dictate into any Windows app with Pearlflow?
              </h3>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Install Pearlflow, choose an offline Whisper model once in Settings, then hold Ctrl+Space
                (or double-tap to lock hands-free) inside any app. Releasing automatically pastes
                formatted text.
              </p>
            </SpotlightCard>

            <SpotlightCard className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 shadow-sm dark:shadow-none">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                How do I close or hide the Pearlflow floating pill?
              </h3>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Releasing Ctrl+Space or pressing Esc stops or cancels active dictation, and right-clicking
                the Pearlflow system tray icon lets you toggle the floating pill or quit the app.
              </p>
            </SpotlightCard>

            <SpotlightCard className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#111113] p-5 shadow-sm dark:shadow-none">
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">
                Which offline Whisper ONNX models are supported?
              </h3>
              <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Pearlflow supports Whisper Tiny (~40 MB), Whisper Base (~75 MB, recommended), and
                Whisper Small (~245 MB) quantized for fast CPU inference.
              </p>
            </SpotlightCard>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 dark:border-white/10 py-8 px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2.5">
            <PearlflowLogo size="sm" />
            <span>· Free Offline Desktop Voice Studio</span>
          </div>
          <div className="flex items-center gap-5">
            <a
              href={studioHref}
              className="hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              Open Web Studio
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              GitHub Repository
            </a>
            <a
              href={`${GITHUB_REPO_URL}/releases`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              All Releases
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
