export const WHISPER_SAMPLE_RATE = 16000;

/**
 * Cleans, high-pass filters, applies mild presence boost, trims dead silence via
 * adaptive noise-floor VAD, and normalizes quiet laptop microphones cleanly.
 */
export function preprocessAudioForSpeech(
  raw: Float32Array,
  options?: { trimSilence?: boolean; fastPadding?: boolean }
): Float32Array | null {
  if (raw.length < WHISPER_SAMPLE_RATE * 0.14) return null;

  const trimSilence = options?.trimSilence !== false;
  const fastPadding = options?.fastPadding === true;

  // 1. Compute DC offset
  let mean = 0;
  for (let i = 0; i < raw.length; i += 1) {
    mean += raw[i];
  }
  mean /= raw.length;

  // 2. 80Hz high-pass (fan/AC rumble removal) + gentle high-frequency speech clarity emphasis
  const filtered = new Float32Array(raw.length);
  const hpAlpha = 0.969;
  let prevX = 0;
  let prevHp = 0;
  let prevClean = 0;
  let peak = 0;
  let sumSq = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const x = raw[i] - mean;
    const hp = hpAlpha * (prevHp + x - prevX);
    prevX = x;
    prevHp = hp;

    // Gentle pre-emphasis (+0.16) keeps fricatives/plosives sharp ("sh", "in" vs "i can")
    const emphasized = hp - 0.16 * prevClean;
    prevClean = hp;

    filtered[i] = emphasized;
    const abs = emphasized < 0 ? -emphasized : emphasized;
    if (abs > peak) peak = abs;
    sumSq += emphasized * emphasized;
  }

  const globalRms = Math.sqrt(sumSq / filtered.length);
  // Early bail-out if the clip is silence/room floor (< 1ms CPU instead of running Whisper)
  if (peak < 0.0018 && globalRms < 0.0003) {
    return null;
  }

  let trimmed = filtered;

  if (trimSilence) {
    // 3. 10ms energy frames with conservative floor so quiet initial consonants ("sk...", "th...") are never clipped
    const frameLen = 160;
    const frameCount = Math.floor(filtered.length / frameLen);
    if (frameCount > 4) {
      const frameRms = new Float32Array(frameCount);
      let minFrame = Infinity;

      for (let f = 0; f < frameCount; f += 1) {
        const start = f * frameLen;
        let sq = 0;
        for (let j = start; j < start + frameLen; j += 1) {
          const v = filtered[j];
          sq += v * v;
        }
        const rmsVal = Math.sqrt(sq / frameLen);
        frameRms[f] = rmsVal;
        if (rmsVal < minFrame) minFrame = rmsVal;
      }

      // Cap noise-floor multiplier and globalRms so continuous speech (no silence frames) is never dropped
      const speechThreshold = Math.max(
        0.0016,
        Math.min(0.02, minFrame * 2.1),
        Math.min(0.0095, globalRms * 0.08)
      );
      const padSamples = Math.round(WHISPER_SAMPLE_RATE * 0.26);
      let firstSpeechSample = 0;
      let lastSpeechSample = filtered.length;
      let foundSpeech = false;

      for (let f = 0; f < frameCount; f += 1) {
        if (frameRms[f] >= speechThreshold) {
          firstSpeechSample = Math.max(0, f * frameLen - padSamples);
          foundSpeech = true;
          break;
        }
      }

      if (!foundSpeech) {
        return null;
      }

      for (let f = frameCount - 1; f >= 0; f -= 1) {
        if (frameRms[f] >= speechThreshold) {
          lastSpeechSample = Math.min(filtered.length, (f + 1) * frameLen + padSamples);
          break;
        }
      }

      if (lastSpeechSample - firstSpeechSample >= WHISPER_SAMPLE_RATE * 0.14) {
        trimmed = filtered.subarray(firstSpeechSample, lastSpeechSample);
      }
    }
  }

  // 4. Local speech-aware RMS compressor + peak guard so loud transients/syllables
  // never suppress quiet, fast syllables (e.g. "ad-" in "admin") while silence floor stays calm.
  let trimmedPeak = 0;
  let trimmedSumSq = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const val = trimmed[i];
    const abs = val < 0 ? -val : val;
    if (abs > trimmedPeak) trimmedPeak = abs;
    trimmedSumSq += val * val;
  }

  const trimmedRms = Math.sqrt(trimmedSumSq / Math.max(1, trimmed.length));
  let normalized: Float32Array;
  if (trimmedRms > 0.0004 || (trimmedPeak > 0 && trimmedPeak < 0.65)) {
    const rmsGain = trimmedRms > 0.0004 ? 0.1 / trimmedRms : 1;
    const peakFloorGain = trimmedPeak > 0 ? 0.72 / trimmedPeak : 1;
    const baseGain = Math.min(14, Math.max(rmsGain, Math.min(4, peakFloorGain)));

    // Per-20ms frame speech-gated local leveling (only lifts active speech frames, never background noise)
    const hop = 320;
    const frameCount = Math.ceil(trimmed.length / hop);
    const localFloor = Math.max(0.002, globalRms * 0.06);
    const smoothedGains = new Float32Array(frameCount);
    let currentFrameGain = baseGain;

    for (let f = 0; f < frameCount; f += 1) {
      const start = f * hop;
      const end = Math.min(trimmed.length, start + hop);
      let sq = 0;
      for (let j = start; j < end; j += 1) {
        const s = trimmed[j];
        sq += s * s;
      }
      const fRms = Math.sqrt(sq / Math.max(1, end - start));
      const targetGain =
        fRms >= localFloor
          ? Math.min(baseGain * 4.5, Math.max(baseGain, 0.085 / Math.max(fRms, 0.004)))
          : baseGain;
      currentFrameGain = currentFrameGain * 0.45 + targetGain * 0.55;
      smoothedGains[f] = Math.min(18, currentFrameGain);
    }

    normalized = new Float32Array(trimmed.length);
    const knee = 0.52;
    for (let i = 0; i < trimmed.length; i += 1) {
      const gain = smoothedGains[Math.min(frameCount - 1, Math.floor(i / hop))];
      const scaled = trimmed[i] * gain;
      const abs = scaled < 0 ? -scaled : scaled;
      let outSample = scaled;
      if (abs > knee) {
        const excess = abs - knee;
        const compressed = knee + excess / (1 + 2.4 * excess);
        outSample = scaled < 0 ? -compressed : compressed;
      }
      normalized[i] = outSample > 0.96 ? 0.96 : outSample < -0.96 ? -0.96 : outSample;
    }
  } else {
    normalized = trimmed === filtered ? filtered : new Float32Array(trimmed);
  }

  // 5. Pad short utterance boundaries so abrupt mic stops do not clip fast edges or hallucinate
  const leadPad = Math.round(WHISPER_SAMPLE_RATE * (fastPadding ? 0.1 : 0.16));
  const tailPad = Math.round(WHISPER_SAMPLE_RATE * (fastPadding ? 0.14 : 0.24));
  const padded = new Float32Array(leadPad + normalized.length + tailPad);
  padded.set(normalized, leadPad);
  return padded;
}
