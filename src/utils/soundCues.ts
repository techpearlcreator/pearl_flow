let sharedCueCtx: AudioContext | null = null;

function getCueContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCueCtx || sharedCueCtx.state === 'closed') {
    sharedCueCtx = new Ctor();
  }
  if (sharedCueCtx.state === 'suspended') {
    sharedCueCtx.resume().catch(() => undefined);
  }
  return sharedCueCtx;
}

function playTwoTone(freqA: number, freqB: number, peakGain: number): void {
  const ctx = getCueContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freqA, now);
    osc.frequency.exponentialRampToValueAtTime(freqB, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } catch {
    // Ignore audio cue playback failures
  }
}

export function playDictationStartCue(): void {
  playTwoTone(523.25, 698.46, 0.055);
}

export function playDictationStopCue(): void {
  playTwoTone(622.25, 466.16, 0.045);
}
