import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Eye,
  ExternalLink,
  HelpCircle,
  Keyboard,
  Languages,
  Linkedin,
  Mail,
  MessageCircle,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  NotebookPen,
  Share2,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Sun,
  Terminal,
  Volume2,
  X,
} from 'lucide-react';
import { PearlflowLogo, PearlflowMark } from '../components/PearlflowLogo';
import { DictionaryEntry, ToneMode } from '../types/dictation';
import { formatDictationText } from '../utils/formatter';
import { playDictationStartCue, playDictationStopCue } from '../utils/soundCues';
import { STARTER_DICTIONARY, STARTER_SNIPPETS } from '../utils/storage';
import { AcousticCanvas } from './AcousticCanvas';
import {
  APP_AUTO_TONES,
  GUIDE_FAQ,
  GUIDE_MODELS,
  GUIDE_TABS,
  GUIDE_VOICE_COMMANDS,
  type GuideTabId,
  SETUP_STEPS,
  TRIGGER_MODES,
} from './guideData';
import { SpotlightCard } from './SpotlightCard';

type SimAppId = 'antigravity' | 'tanglish' | 'gmail' | 'slack' | 'terminal';
type DownloadFlavor = 'installer' | 'portable';
type PipelineStage = 'idle' | 'listening' | 'context' | 'pasted';

interface SimAppPreset {
  id: SimAppId;
  name: string;
  windowTitle: string;
  tone: ToneMode;
  tanglish?: boolean;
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
    id: 'tanglish',
    name: 'Tamil / Tanglish',
    windowTitle: 'Student Notes — Tamil & Tanglish → English',
    tone: 'clean',
    tanglish: true,
    icon: Languages,
    sampleRaw:
      'machan naan naalaiku assignment submit pannitten comma konjam review pannunga next line deployment check pannalama question mark',
    placeholder: 'Speak in Tamil or Tanglish — clean English appears here...',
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
    placeholder: 'PS C:\\Pearl flow> ...',
  },
];

const VOICE_COMMAND_CHIPS = [
  { label: '+ comma', snippet: 'comma' },
  { label: '+ next line', snippet: 'next line' },
  { label: '+ scratch that', snippet: 'scratch that' },
  { label: '+ camel case', snippet: 'camel case auth token' },
  { label: '+ konjam review pannunga', snippet: 'konjam review pannunga' },
];

const CORE_PILLARS = [
  {
    icon: Keyboard,
    eyebrow: 'System-Wide',
    title: 'Hold Right Alt anywhere',
    description:
      'Speak inside any Windows app—Antigravity, Gmail, Slack, or VS Code—with a non-stealing floating capsule and automatic clipboard restore.',
  },
  {
    icon: Languages,
    eyebrow: 'Student-Ready',
    title: 'Tamil & Tanglish → English',
    description:
      'Speak naturally in Tamil or code-switched Tanglish and get clean English offline using multilingual Whisper translate plus local Tanglish cleanup and Bilingual Notes.',
  },
  {
    icon: ShieldCheck,
    eyebrow: '100% On-Device',
    title: 'Local ONNX Whisper ($0)',
    description:
      'Runs Tiny (40 MB), Base (75 MB), or Small (245 MB) quantized models directly on your CPU—zero subscriptions, zero API keys, and zero audio uploads.',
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
const SITE_URL = 'https://techpearlcreator.github.io/pearl_flow/';
const GITHUB_REPO = 'techpearlcreator/pearl_flow';
const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
const RELEASE_BASE_URL = `${GITHUB_REPO_URL}/releases/download/v1.2.0`;
const ABACUS_BASE = 'https://abacus.jasoncameron.dev';
const ABACUS_NS = 'techpearlcreator-pearlflow';
const TRACTION_STORAGE_KEY = 'pearlflow_web_traction_v1';
const SESSION_VISIT_FLAG = 'pearlflow_visit_counted_v1';

const SHARE_TEXT =
  'Pearlflow — free 100% offline voice dictation for Windows with instant auto-paste and Tamil / Tanglish → English translation.';

const DOWNLOAD_FILES: Record<
  DownloadFlavor,
  { label: string; fileName: string; releaseAsset: string; size: string; note: string }
> = {
  installer: {
    label: 'Windows Installer',
    fileName: 'Pearlflow Setup 1.2.0.exe',
    releaseAsset: 'Pearlflow-Setup-1.2.0.exe',
    size: '~241 MB',
    note: 'Standard NSIS installer with Start Menu & Desktop shortcuts (Windows 10/11 x64).',
  },
  portable: {
    label: 'Windows Portable',
    fileName: 'Pearlflow 1.2.0.exe',
    releaseAsset: 'Pearlflow-1.2.0.exe',
    size: '~933 MB',
    note: 'Single standalone executable — launch directly from any folder or USB drive.',
  },
};

interface TractionMetrics {
  visits: number;
  shares: number;
  downloads: number;
  stars: number;
  syncedOnline: boolean;
}

function loadCachedTraction(): TractionMetrics {
  try {
    const raw = localStorage.getItem(TRACTION_STORAGE_KEY);
    if (!raw) return { visits: 1, shares: 0, downloads: 13, stars: 0, syncedOnline: false };
    const parsed = JSON.parse(raw) as Partial<TractionMetrics>;
    return {
      visits: typeof parsed.visits === 'number' && parsed.visits > 0 ? parsed.visits : 1,
      shares: typeof parsed.shares === 'number' && parsed.shares >= 0 ? parsed.shares : 0,
      downloads: typeof parsed.downloads === 'number' && parsed.downloads >= 0 ? parsed.downloads : 13,
      stars: typeof parsed.stars === 'number' && parsed.stars >= 0 ? parsed.stars : 0,
      syncedOnline: false,
    };
  } catch {
    return { visits: 1, shares: 0, downloads: 13, stars: 0, syncedOnline: false };
  }
}

function saveCachedTraction(next: TractionMetrics): void {
  try {
    localStorage.setItem(TRACTION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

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
  const [activeGuideTab, setActiveGuideTab] = useState<GuideTabId>('setup');
  const [downloadToast, setDownloadToast] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  const [traction, setTraction] = useState<TractionMetrics>(loadCachedTraction);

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
    tanglish: '',
    gmail: '',
    slack: '',
    terminal: '',
  });
  const [pillToast, setPillToast] = useState<string | null>(null);

  const simTimerRef = useRef<number | null>(null);
  const barTimerRef = useRef<number | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const liveMicCtxRef = useRef<AudioContext | null>(null);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  });

  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const springTiltX = useSpring(tiltX, { stiffness: 160, damping: 20 });
  const springTiltY = useSpring(tiltY, { stiffness: 160, damping: 20 });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Fetch global traction metrics (Abacus public visits/shares + GitHub stars & release downloads)
  useEffect(() => {
    let cancelled = false;

    const syncTraction = async () => {
      const visitAction = (() => {
        try {
          if (sessionStorage.getItem(SESSION_VISIT_FLAG)) return 'get';
          sessionStorage.setItem(SESSION_VISIT_FLAG, '1');
          return 'hit';
        } catch {
          return 'hit';
        }
      })();

      const [visitsRes, sharesRes, repoRes, releasesRes] = await Promise.allSettled([
        fetch(`${ABACUS_BASE}/${visitAction}/${ABACUS_NS}/visits`).then((r) =>
          r.ok ? (r.json() as Promise<{ value?: number }>) : null
        ),
        fetch(`${ABACUS_BASE}/get/${ABACUS_NS}/shares`).then((r) =>
          r.ok ? (r.json() as Promise<{ value?: number }>) : null
        ),
        fetch(`https://api.github.com/repos/${GITHUB_REPO}`).then((r) =>
          r.ok ? (r.json() as Promise<{ stargazers_count?: number }>) : null
        ),
        fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases`).then((r) =>
          r.ok
            ? (r.json() as Promise<Array<{ assets?: Array<{ download_count?: number }> }>>)
            : null
        ),
      ]);

      if (cancelled) return;

      setTraction((prev) => {
        let synced = false;
        let nextVisits = prev.visits;
        let nextShares = prev.shares;
        let nextStars = prev.stars;
        let nextDownloads = prev.downloads;

        if (visitsRes.status === 'fulfilled' && typeof visitsRes.value?.value === 'number') {
          nextVisits = Math.max(1, visitsRes.value.value);
          synced = true;
        }
        if (sharesRes.status === 'fulfilled' && typeof sharesRes.value?.value === 'number') {
          nextShares = Math.max(prev.shares, sharesRes.value.value);
          synced = true;
        }
        if (repoRes.status === 'fulfilled' && typeof repoRes.value?.stargazers_count === 'number') {
          nextStars = repoRes.value.stargazers_count;
          synced = true;
        }
        if (releasesRes.status === 'fulfilled' && Array.isArray(releasesRes.value)) {
          const totalDl = releasesRes.value.reduce(
            (sum, rel) =>
              sum +
              (rel.assets ?? []).reduce(
                (assetSum, asset) => assetSum + (asset.download_count ?? 0),
                0
              ),
            0
          );
          nextDownloads = Math.max(prev.downloads, totalDl);
          synced = true;
        }

        const updated: TractionMetrics = {
          visits: nextVisits,
          shares: nextShares,
          downloads: nextDownloads,
          stars: nextStars,
          syncedOnline: synced,
        };
        saveCachedTraction(updated);
        return updated;
      });
    };

    syncTraction().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const recordShare = useCallback((channelLabel: string) => {
    setTraction((prev) => {
      const optimistic: TractionMetrics = {
        ...prev,
        shares: prev.shares + 1,
      };
      saveCachedTraction(optimistic);
      return optimistic;
    });

    setShareToast(`Shared via ${channelLabel} — thank you!`);
    window.setTimeout(() => setShareToast(null), 2600);

    fetch(`${ABACUS_BASE}/hit/${ABACUS_NS}/shares`)
      .then((r) => (r.ok ? (r.json() as Promise<{ value?: number }>) : null))
      .then((data) => {
        if (typeof data?.value === 'number') {
          setTraction((prev) => {
            const next: TractionMetrics = {
              ...prev,
              shares: Math.max(prev.shares, data.value!),
              syncedOnline: true,
            };
            saveCachedTraction(next);
            return next;
          });
        }
      })
      .catch(() => undefined);
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : SITE_URL;
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT} ${shareUrl}`);
      setLinkCopied(true);
      recordShare('Link Copy');
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      setShareToast('Copy link manually from the address bar.');
    }
  }, [recordShare]);

  const handleNativeShare = useCallback(async () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : SITE_URL;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Pearlflow — Free Offline Voice Dictation',
          text: SHARE_TEXT,
          url: shareUrl,
        });
        recordShare('System Share');
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    setShareModalOpen(true);
  }, [recordShare]);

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
      tanglishMode: Boolean(activeApp.tanglish),
      dictionary: useDictionary ? DEMO_DICTIONARY : [],
      snippets: DEMO_SNIPPETS,
    });
  }, [activeApp.tanglish, effectiveTone, rawTranscript, removeFillers, useDictionary]);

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
        }, 160);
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

  useEffect(() => {
    const isEditable = (el: EventTarget | null) =>
      el instanceof HTMLElement &&
      (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && shareModalOpen) {
        setShareModalOpen(false);
        return;
      }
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
  }, [isSimListening, shareModalOpen, startSimulation, stopSimulation]);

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
    setTraction((prev) => {
      const next: TractionMetrics = { ...prev, downloads: prev.downloads + 1 };
      saveCachedTraction(next);
      return next;
    });
    setDownloadToast(
      isLocalHost
        ? `Downloading ${activeDownload.fileName} directly from your local build...`
        : `Downloading ${activeDownload.releaseAsset} from GitHub Releases...`
    );
    window.setTimeout(() => setDownloadToast(null), 3800);
  };

  const shareUrl = typeof window !== 'undefined' ? window.location.href : SITE_URL;
  const encodedShareUrl = encodeURIComponent(shareUrl);
  const encodedShareText = encodeURIComponent(SHARE_TEXT);

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 dark:bg-[#0B0C0E] dark:text-zinc-100 transition-colors duration-200 overflow-x-hidden">
      {/* Hairline Progress */}
      <motion.div
        style={{ scaleX: smoothProgress }}
        className="fixed top-0 left-0 right-0 z-50 h-[2px] origin-left bg-gradient-to-r from-emerald-500 via-sky-400 to-emerald-300"
      />

      {/* Minimal Google-Style Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/70 dark:border-white/[0.06] bg-[#F8F9FA]/85 dark:bg-[#0B0C0E]/80 backdrop-blur-xl">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6">
          {/* Square brand label badge touching the top edge of the screen */}
          <div className="w-[116px] sm:w-[136px] h-9 shrink-0">
            <motion.a
              href="#top"
              aria-label="Pearlflow — Home"
              onMouseEnter={() => setLogoReplayKey((k) => k + 1)}
              whileHover={{ y: 2 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="group absolute top-0 left-6 z-50 flex h-[112px] w-[112px] sm:h-[132px] sm:w-[132px] flex-col items-center justify-center gap-2 rounded-t-none rounded-b-2xl border border-t-0 border-zinc-200/90 border-b-2 border-b-emerald-500/75 dark:border-white/15 dark:border-b dark:border-b-white/15 bg-white dark:bg-[#141417] p-3 shadow-[0_14px_34px_-10px_rgba(9,9,11,0.18)] dark:shadow-2xl dark:shadow-black/70 hover:border-emerald-500/50 dark:hover:border-white/30 focus-visible:outline-none"
            >
              <PearlflowMark className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl shadow-sm" />
              <AnimatedPearlflowName
                replayKey={logoReplayKey}
                className="text-sm sm:text-base leading-none"
              />
            </motion.a>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium text-zinc-600 dark:text-zinc-400">
            <a href="#sandbox" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Live Sandbox
            </a>
            <a href="#features" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Tamil &amp; Offline
            </a>
            <a href="#guide" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Guide
            </a>
            <a href="#download" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Download
            </a>
            <a href="#traction" className="hover:text-zinc-950 dark:hover:text-white transition-colors">
              Traction
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              aria-label="Share Pearlflow"
              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/12 bg-white dark:bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Share</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-zinc-200 dark:border-white/12 bg-white dark:bg-white/[0.04] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <a
              href={studioHref}
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-200 dark:border-white/12 bg-white dark:bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors"
            >
              <span>Web Studio</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            <a
              href="#download"
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 dark:bg-white px-4 py-1.5 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Get App</span>
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Airy Google-Style Hero */}
        <section className="relative overflow-hidden">
          <AcousticCanvas energy={canvasEnergy} active={isSimListening} theme={theme} />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-[420px] max-w-4xl rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.16),rgba(56,189,248,0.06),transparent)] blur-3xl"
          />

          <div className="relative z-10 mx-auto max-w-4xl px-6 pt-20 pb-16 sm:pt-28 sm:pb-24 text-center space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-zinc-200 dark:border-white/12 bg-white/80 dark:bg-white/[0.04] px-4 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>v1.2.0 · Top-Center 3-Icon Capsule · Bot-Free Note Taker &amp; Tamil / Tanglish → English</span>
              </div>

              <h1 className="font-display text-4xl sm:text-6xl lg:text-[4.5rem] font-semibold tracking-[-0.03em] leading-[1.06] text-zinc-950 dark:text-white">
                Speak naturally.
                <br />
                <span className="bg-gradient-to-r from-emerald-500 via-teal-400 to-sky-400 bg-clip-text text-transparent">
                  Write anywhere offline.
                </span>
              </h1>

              <p className="mx-auto max-w-xl text-base sm:text-lg text-zinc-600 dark:text-zinc-400 leading-relaxed font-normal">
                Hold{' '}
                <kbd className="rounded-md border border-zinc-300 dark:border-white/15 bg-white dark:bg-white/[0.06] px-2 py-0.5 font-mono text-xs text-zinc-900 dark:text-zinc-100">
                  Right Alt
                </kbd>{' '}
                in any Windows app. Speak in English, Tamil, or Tanglish—and release to paste clean,
                formatted text straight into your cursor.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <motion.a
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  href={downloadHref}
                  download={isLocalHost ? activeDownload.fileName : undefined}
                  onClick={handleTriggerDownload}
                  className="inline-flex items-center gap-2 rounded-full bg-zinc-950 dark:bg-white px-7 py-3.5 text-sm font-semibold text-white dark:text-zinc-950 shadow-lg shadow-emerald-500/10 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                >
                  <Download className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
                  <span>Download for Windows</span>
                </motion.a>

                <motion.a
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  href="#sandbox"
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-6 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors backdrop-blur-md"
                >
                  <span>Try Live Sandbox</span>
                  <ArrowUpRight className="h-4 w-4" />
                </motion.a>

                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-white/15 bg-white/80 dark:bg-white/[0.04] px-5 py-3.5 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/[0.08] transition-colors backdrop-blur-md"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Share</span>
                </button>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Clean Interactive Studio Sandbox */}
        <section id="sandbox" className="mx-auto max-w-6xl px-6 pb-20">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
            className="rounded-3xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#121317] p-5 sm:p-8 shadow-sm dark:shadow-2xl space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-950 dark:text-white">
                  Try it right here
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  Pick a target app—or try <strong className="font-medium text-zinc-900 dark:text-zinc-200">Tamil / Tanglish</strong>—and hold{' '}
                  <kbd className="rounded border border-zinc-300 dark:border-white/15 bg-zinc-50 dark:bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11px]">
                    Space
                  </kbd>{' '}
                  to test live formatting.
                </p>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0C0E] p-1">
                {SIM_APPS.map((app) => {
                  const Icon = app.icon;
                  const active = app.id === selectedAppId;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => handleSelectApp(app)}
                      className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'text-white dark:text-zinc-950'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sim-app-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-zinc-950 dark:bg-white"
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
              {/* Input Controls */}
              <div className="lg:col-span-5 space-y-4 rounded-2xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-[#0B0C0E] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="sim-raw-input"
                    className="text-xs font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Spoken Input ({activeApp.tanglish ? 'Tamil / Tanglish' : 'Raw Speech'})
                  </label>
                  <button
                    type="button"
                    onClick={() => setRawTranscript(activeApp.sampleRaw)}
                    className="text-[11px] font-mono text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                  >
                    Reset
                  </button>
                </div>

                <textarea
                  id="sim-raw-input"
                  rows={4}
                  value={rawTranscript}
                  onChange={(e) => setRawTranscript(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#121317] p-3 text-xs leading-relaxed text-zinc-800 dark:text-zinc-200 focus:border-zinc-400 dark:focus:border-white/30 focus:outline-none"
                />

                <div className="flex flex-wrap gap-1.5">
                  {VOICE_COMMAND_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleAppendCommand(chip.snippet)}
                      className="rounded-full border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#121317] px-2.5 py-1 font-mono text-[11px] text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5 pt-3 border-t border-zinc-200 dark:border-white/[0.07] text-xs">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      Auto-Tone ({activeApp.tone})
                    </span>
                    <input
                      type="checkbox"
                      checked={autoToneEnabled}
                      onChange={(e) => setAutoToneEnabled(e.target.checked)}
                      className="h-4 w-4 accent-zinc-900 dark:accent-white"
                    />
                  </label>

                  {!autoToneEnabled && (
                    <div className="grid grid-cols-4 gap-1 rounded-full border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#121317] p-1">
                      {(['clean', 'email', 'chat', 'code'] as ToneMode[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setManualTone(t)}
                          className={`rounded-full py-1 text-[11px] font-medium capitalize transition-colors ${
                            manualTone === t
                              ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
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
                      Strip Fillers (um, uh, machan)
                    </span>
                    <input
                      type="checkbox"
                      checked={removeFillers}
                      onChange={(e) => setRemoveFillers(e.target.checked)}
                      className="h-4 w-4 accent-zinc-900 dark:accent-white"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-zinc-700 dark:text-zinc-300">
                      Custom Dictionary &amp; Tech Terms
                    </span>
                    <input
                      type="checkbox"
                      checked={useDictionary}
                      onChange={(e) => setUseDictionary(e.target.checked)}
                      className="h-4 w-4 accent-zinc-900 dark:accent-white"
                    />
                  </label>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setUseLiveMic((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                        useLiveMic
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-zinc-200 dark:border-white/10 bg-white dark:bg-[#121317] text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {useLiveMic ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
                      <span>{useLiveMic ? 'Live Mic On' : 'Real Mic Waveform'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#121317] px-3 py-1.5 text-[11px] text-zinc-600 dark:text-zinc-400"
                    >
                      <Volume2 className="h-3 w-3" />
                      <span>{soundEnabled ? 'Sound On' : 'Muted'}</span>
                    </button>
                  </div>

                  {micError && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">{micError}</p>
                  )}
                </div>
              </div>

              {/* Target App Preview */}
              <div className="lg:col-span-7 flex flex-col gap-3" style={{ perspective: 1200 }}>
                <motion.div
                  onPointerMove={handleMockupPointerMove}
                  onPointerLeave={handleMockupPointerLeave}
                  style={{ rotateX: springTiltX, rotateY: springTiltY }}
                  className="flex-1 flex flex-col justify-between rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0C0E] overflow-hidden shadow-lg"
                >
                  <div className="flex items-center justify-between border-b border-zinc-200 dark:border-white/[0.07] bg-white dark:bg-[#14151A] px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="h-2.5 w-2.5 rounded-full bg-zinc-300 dark:bg-zinc-700" />
                      <span className="ml-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {activeApp.windowTitle}
                      </span>
                    </div>
                    <span className="rounded-full bg-zinc-100 dark:bg-white/10 px-2.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                      {activeApp.tanglish ? 'Tamil/Tanglish → EN' : `Tone: ${effectiveTone}`}
                    </span>
                  </div>

                  <div className="p-5 flex-1 min-h-[210px] flex flex-col justify-between gap-4">
                    <div className="rounded-xl border border-zinc-200 dark:border-white/[0.07] bg-white dark:bg-[#121317] p-4 min-h-[130px] text-sm leading-relaxed text-zinc-800 dark:text-zinc-100 whitespace-pre-wrap">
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

                    <div className="space-y-2">
                      <AnimatePresence>
                        {(isSimListening || pillToast) && (
                          <motion.div
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 4 }}
                            className="rounded-xl border border-zinc-200 dark:border-white/12 bg-white/95 dark:bg-[#14151A]/95 px-3.5 py-2 text-xs shadow-lg backdrop-blur-md"
                          >
                            {isSimListening ? (
                              <div className="space-y-0.5">
                                <span className="font-mono text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                                  Listening · {activeApp.name}
                                </span>
                                <p className="text-zinc-700 dark:text-zinc-200 line-clamp-2">
                                  {useLiveMic
                                    ? 'Live microphone active — click Release & Paste when done...'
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

                      <div className="flex items-center justify-between gap-3 rounded-full border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#14151A] px-3 py-2 shadow-md">
                        <button
                          type="button"
                          onClick={() =>
                            isSimListening ? stopSimulation(true) : startSimulation()
                          }
                          className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            isSimListening
                              ? 'bg-red-600 text-white hover:bg-red-500'
                              : 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200'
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
                              <span>Simulate</span>
                            </>
                          )}
                        </button>

                        <div className="flex flex-1 items-center justify-center gap-0.5 h-5 overflow-hidden">
                          {simBars.map((lvl, idx) => (
                            <span
                              key={idx}
                              style={{ transform: `scaleY(${lvl})` }}
                              className={`h-4 w-1 rounded-full origin-center transition-transform duration-75 ${
                                isSimListening
                                  ? 'bg-emerald-500 dark:bg-emerald-400'
                                  : 'bg-zinc-300 dark:bg-zinc-700'
                              }`}
                            />
                          ))}
                        </div>

                        <kbd className="hidden sm:inline-block rounded-full border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-2.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:text-zinc-300">
                          Right Alt
                        </kbd>
                      </div>
                    </div>
                  </div>
                </motion.div>

                <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                  {[
                    { id: 'listening', label: '1. Global Hook' },
                    { id: 'context', label: `2. ${activeApp.tanglish ? 'Tamil → EN' : activeApp.name}` },
                    { id: 'pasted', label: '3. Auto-Paste' },
                  ].map((step) => {
                    const active =
                      pipelineStage === step.id ||
                      (pipelineStage === 'pasted' && step.id !== 'listening');
                    return (
                      <div
                        key={step.id}
                        className={`rounded-full border px-3 py-1.5 text-center transition-colors ${
                          active
                            ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-zinc-200 dark:border-white/[0.07] bg-white dark:bg-[#121317] text-zinc-500 dark:text-zinc-400'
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

        {/* Clean Google-Style 3-Pillar Bento */}
        <section id="features" className="mx-auto max-w-6xl px-6 py-12">
          <div className="text-center max-w-2xl mx-auto mb-10 space-y-2">
            <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white">
              Fast, private, built for every voice.
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              Everything runs locally on your laptop—from global hotkeys to Tamil &amp; Tanglish translation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {CORE_PILLARS.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <SpotlightCard key={pillar.title} delay={idx * 0.06} className="p-7 rounded-3xl">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {pillar.eyebrow}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>
                </SpotlightCard>
              );
            })}
          </div>
        </section>

        {/* Interactive Complete User Guide */}
        <section id="guide" className="mx-auto max-w-6xl px-6 py-14">
          <div className="rounded-3xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#121317] p-6 sm:p-10 space-y-8 shadow-sm dark:shadow-2xl">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Complete App Guide · v1.1.0</span>
                </div>
                <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-zinc-950 dark:text-white">
                  Master Pearlflow in 5 minutes
                </h2>
                <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
                  Step-by-step walkthrough covering offline setup, global hotkeys, Tamil / Tanglish translation, bot-free Note Taker, and troubleshooting.
                </p>
              </div>

              <a
                href={`${GITHUB_REPO_URL}/blob/main/USER_GUIDE.md`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors self-start md:self-auto"
              >
                <span>Open USER_GUIDE.md</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>

            {/* Clean Google-Style Interactive Guide Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-zinc-200 dark:border-white/[0.08] pb-4">
              {GUIDE_TABS.map((tab) => {
                const active = activeGuideTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveGuideTab(tab.id)}
                    className={`rounded-full px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0C0E] text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Active Tab Body */}
            {(() => {
              const currentMeta = GUIDE_TABS.find((t) => t.id === activeGuideTab) ?? GUIDE_TABS[0];
              return (
                <div className="space-y-6">
                  <div className="space-y-1">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      {currentMeta.eyebrow}
                    </span>
                    <h3 className="font-display text-lg sm:text-xl font-semibold text-zinc-950 dark:text-white">
                      {currentMeta.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                      {currentMeta.summary}
                    </p>
                  </div>

                  {activeGuideTab === 'setup' && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {SETUP_STEPS.map((item) => (
                        <div
                          key={item.step}
                          className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-5 space-y-3"
                        >
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              STEP {item.step}
                            </span>
                            <span className="rounded-full bg-white dark:bg-white/[0.06] border border-zinc-200 dark:border-white/10 px-2.5 py-0.5 text-[11px] text-zinc-600 dark:text-zinc-300">
                              {item.chip}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-zinc-950 dark:text-white">
                            {item.title}
                          </h4>
                          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                            {item.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeGuideTab === 'workflow' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      <div className="space-y-3">
                        <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Trigger Gestures (Default: Right Alt)
                        </div>
                        {TRIGGER_MODES.map((item) => (
                          <div
                            key={item.mode}
                            className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-4 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-zinc-950 dark:text-white">
                                {item.mode}
                              </span>
                              <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                                {item.gesture}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-600 dark:text-zinc-400">{item.desc}</p>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-3">
                        <div className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          Active-App Auto-Tone Mapping
                        </div>
                        {APP_AUTO_TONES.map((row) => (
                          <div
                            key={row.apps}
                            className="flex items-start justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-4"
                          >
                            <div>
                              <div className="text-sm font-semibold text-zinc-950 dark:text-white">
                                {row.apps}
                              </div>
                              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                                {row.behavior}
                              </p>
                            </div>
                            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
                              {row.tone}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeGuideTab === 'tamil-notes' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                          <Languages className="h-4 w-4 text-emerald-500" />
                          <span>Tamil / Tanglish → English (Offline)</span>
                        </div>
                        <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          <li className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                            <span>
                              In <strong>Settings → Language</strong>, pick <code>Tamil / Tanglish → English (Offline)</code> (<code>ta-IN</code>). Pearlflow automatically selects a multilingual model (<strong>Whisper Small Multilingual</strong> recommended).
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                            <span>
                              Hold <strong>Right Alt</strong> and speak in Tamil or mixed Tanglish—Whisper translates offline while Tanglish cleanup refines everyday terms.
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mt-0.5 shrink-0" />
                            <span>
                              Enable <strong>Bilingual: On</strong> in Note Taker or Settings to store both English and original Tamil/Tanglish lines.
                            </span>
                          </li>
                        </ul>
                      </div>

                      <div className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-5 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                          <NotebookPen className="h-4 w-4 text-sky-500" />
                          <span>Bot-Free Offline Note Taker</span>
                        </div>
                        <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          <li className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-sky-500 mt-0.5 shrink-0" />
                            <span>
                              Switch between <strong>Mic</strong> (solo voice notes) and <strong>Mic + System</strong> (captures call audio + your mic with no meeting bot).
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-sky-500 mt-0.5 shrink-0" />
                            <span>
                              Clauses stream live with timestamps and automatic <strong>You / Other</strong> speaker labels.
                            </span>
                          </li>
                          <li className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-sky-500 mt-0.5 shrink-0" />
                            <span>
                              Generates on-device <strong>Key Points</strong>, <strong>Action Items</strong>, and <strong>Decisions</strong> with 1-click <code>.md</code> export.
                            </span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  )}

                  {activeGuideTab === 'commands' && (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {GUIDE_VOICE_COMMANDS.map((cmd) => (
                          <div
                            key={cmd.spoken}
                            className="rounded-xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-3 space-y-1 text-xs"
                          >
                            <div className="font-mono font-semibold text-zinc-900 dark:text-white">
                              {cmd.spoken}
                            </div>
                            <div className="text-zinc-500 dark:text-zinc-400">{cmd.output}</div>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                        {GUIDE_MODELS.map((m) => (
                          <div
                            key={m.name}
                            className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-4 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-zinc-950 dark:text-white flex items-center gap-1.5">
                                <Cpu className="h-3.5 w-3.5 text-emerald-500" />
                                {m.name}
                              </span>
                              <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                                {m.size}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-600 dark:text-zinc-400">{m.role}</p>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-4 text-xs text-zinc-600 dark:text-zinc-300">
                        <strong className="text-zinc-950 dark:text-white">Exact Live vs Dual-Engine:</strong>{' '}
                        Keep Dual-Engine <strong>Off</strong> (Default) so live words match your final output, or turn it <strong>On</strong> for faster Tiny live previews refined on pause. Add project acronyms in <strong>Custom Dictionary</strong> and templates in <strong>Voice Snippets</strong>.
                      </div>
                    </div>
                  )}

                  {activeGuideTab === 'faq' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {GUIDE_FAQ.map((item) => (
                        <div
                          key={item.q}
                          className="rounded-2xl border border-zinc-200 dark:border-white/[0.08] bg-zinc-50 dark:bg-[#0B0C0E] p-5 space-y-2"
                        >
                          <div className="flex items-start gap-2 text-sm font-semibold text-zinc-950 dark:text-white">
                            <HelpCircle className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                            <span>{item.q}</span>
                          </div>
                          <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 pl-6">
                            {item.a}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </section>

        {/* Minimal Download Section */}
        <section id="download" className="mx-auto max-w-4xl px-6 py-16">
          <SpotlightCard className="p-6 sm:p-10 rounded-3xl">
            <div className="space-y-7">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950 dark:text-white">
                    Download Pearlflow v1.1.0
                  </h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Free for Windows 10 &amp; 11. No account or subscription required.
                  </p>
                </div>

                <div className="inline-flex rounded-full border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0C0E] p-1 self-start">
                  {(['installer', 'portable'] as DownloadFlavor[]).map((flavor) => {
                    const active = selectedFlavor === flavor;
                    return (
                      <button
                        key={flavor}
                        type="button"
                        onClick={() => setSelectedFlavor(flavor)}
                        className={`relative rounded-full px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          active
                            ? 'text-white dark:text-zinc-950'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="download-flavor-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-zinc-950 dark:bg-white"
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

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0C0E] p-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                      {activeDownload.fileName}
                    </span>
                    <span className="rounded-full bg-zinc-200/80 dark:bg-white/10 px-2.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                      {activeDownload.size}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">{activeDownload.note}</p>
                </div>

                <motion.a
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  href={downloadHref}
                  download={isLocalHost ? activeDownload.fileName : undefined}
                  onClick={handleTriggerDownload}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-zinc-950 dark:bg-white px-6 py-3 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
                  <span>Download .exe</span>
                </motion.a>
              </div>

              <AnimatePresence>
                {downloadToast && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                  >
                    <Check className="h-4 w-4 shrink-0" />
                    <span>{downloadToast}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-zinc-200 dark:border-white/[0.07] text-xs text-zinc-600 dark:text-zinc-400">
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-semibold">
                    01 · Install &amp; Open
                  </span>
                  <p className="mt-1">
                    Run the installer (click More info → Run anyway if SmartScreen prompts).
                  </p>
                </div>
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-semibold">
                    02 · Pick Language &amp; Model
                  </span>
                  <p className="mt-1">
                    Load Base (~75 MB) for English, or Small (~245 MB) for Tamil / Tanglish → English.
                  </p>
                </div>
                <div>
                  <span className="font-mono text-zinc-900 dark:text-zinc-100 font-semibold">
                    03 · Hold Right Alt
                  </span>
                  <p className="mt-1">
                    Speak in any app and release to paste formatted English straight into your cursor.
                  </p>
                </div>
              </div>
            </div>
          </SpotlightCard>
        </section>

        {/* Bottom Website Traction & Share Strip */}
        <section id="traction" className="mx-auto max-w-6xl px-6 pb-14">
          <div className="rounded-3xl border border-zinc-200 dark:border-white/[0.08] bg-white dark:bg-[#121317] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-600 dark:text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>
                    {traction.syncedOnline ? 'Live Website & GitHub Traction' : 'Traction Snapshot (Offline Cache)'}
                  </span>
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-zinc-950 dark:text-white">
                  Help spread free offline voice dictation
                </h2>
              </div>

              {/* Share Action Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share Pearlflow</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  {linkCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{linkCopied ? 'Copied' : 'Copy Link'}</span>
                </button>

                <a
                  href={`https://twitter.com/intent/tweet?text=${encodedShareText}&url=${encodedShareUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordShare('X')}
                  aria-label="Share on X"
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <span>X / Twitter</span>
                </a>

                <a
                  href={`https://wa.me/?text=${encodedShareText}%20${encodedShareUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordShare('WhatsApp')}
                  aria-label="Share on WhatsApp"
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedShareUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordShare('LinkedIn')}
                  aria-label="Share on LinkedIn"
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <Linkedin className="h-3.5 w-3.5 text-sky-500" />
                  <span>LinkedIn</span>
                </a>
              </div>
            </div>

            {shareToast && (
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {shareToast}
              </p>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-zinc-200 dark:border-white/[0.07]">
              <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50 dark:bg-[#0B0C0E] p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <Eye className="h-3.5 w-3.5 text-sky-400" />
                  <span>Website Visits</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {traction.visits.toLocaleString()}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50 dark:bg-[#0B0C0E] p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Shares</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {traction.shares.toLocaleString()}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50 dark:bg-[#0B0C0E] p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <Download className="h-3.5 w-3.5 text-violet-400" />
                  <span>App Downloads</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {traction.downloads.toLocaleString()}
                </p>
              </div>

              <div className="rounded-2xl border border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50 dark:bg-[#0B0C0E] p-4">
                <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <Star className="h-3.5 w-3.5 text-amber-400" />
                  <span>GitHub Stars</span>
                </div>
                <p className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-zinc-950 dark:text-white">
                  {traction.stars.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Share Modal */}
      <AnimatePresence>
        {shareModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
            onClick={() => setShareModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-zinc-200 dark:border-white/12 bg-white dark:bg-[#121317] p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-zinc-950 dark:text-white">
                  Share Pearlflow
                </h3>
                <button
                  type="button"
                  onClick={() => setShareModalOpen(false)}
                  aria-label="Close share dialog"
                  className="rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10 hover:text-zinc-900 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {SHARE_TEXT}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-4 py-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                >
                  {linkCopied ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span>{linkCopied ? 'Link Copied!' : 'Copy Share Link'}</span>
                </button>

                <a
                  href={`https://wa.me/?text=${encodedShareText}%20${encodedShareUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordShare('WhatsApp')}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-4 py-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                >
                  <MessageCircle className="h-4 w-4 text-emerald-500" />
                  <span>WhatsApp</span>
                </a>

                <a
                  href={`https://twitter.com/intent/tweet?text=${encodedShareText}&url=${encodedShareUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordShare('X')}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-4 py-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                >
                  <span>Share on X</span>
                </a>

                <a
                  href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedShareUrl}`}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => recordShare('LinkedIn')}
                  className="flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 dark:border-white/12 bg-zinc-50 dark:bg-[#0B0C0E] px-4 py-3 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                >
                  <Linkedin className="h-4 w-4 text-sky-500" />
                  <span>LinkedIn</span>
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Calm Minimal Footer */}
      <footer className="border-t border-zinc-200/80 dark:border-white/[0.07] py-8 px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2.5">
            <PearlflowLogo size="sm" />
            <span>· Free Offline Voice Studio · Tamil &amp; Tanglish → English</span>
          </div>
          <div className="flex items-center gap-5">
            <a
              href={studioHref}
              className="hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              Web Studio
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              GitHub
            </a>
            <a
              href={`${GITHUB_REPO_URL}/releases`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-zinc-900 dark:hover:text-white transition-colors"
            >
              Releases
            </a>
            <span className="inline-flex items-center gap-1 font-mono text-[11px]">
              <Cpu className="h-3 w-3" />
              ONNX CPU
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
