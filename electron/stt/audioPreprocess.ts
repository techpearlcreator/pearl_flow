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

  // 4. Auto-gain normalize quiet speech cleanly up to ~0.72 peak (18x max boost)
  let trimmedPeak = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const abs = trimmed[i] < 0 ? -trimmed[i] : trimmed[i];
    if (abs > trimmedPeak) trimmedPeak = abs;
  }

  let normalized: Float32Array;
  if (trimmedPeak > 0 && trimmedPeak < 0.6) {
    const gain = Math.min(18, 0.72 / trimmedPeak);
    normalized = new Float32Array(trimmed.length);
    for (let i = 0; i < trimmed.length; i += 1) {
      const amplified = trimmed[i] * gain;
      normalized[i] = amplified > 0.98 ? 0.98 : amplified < -0.98 ? -0.98 : amplified;
    }
  } else {
    normalized = trimmed === filtered ? filtered : new Float32Array(trimmed);
  }

  // 5. Pad short utterance boundaries so abrupt mic stops do not cause hallucinations
  const leadPad = Math.round(WHISPER_SAMPLE_RATE * (fastPadding ? 0.06 : 0.12));
  const tailPad = Math.round(WHISPER_SAMPLE_RATE * (fastPadding ? 0.1 : 0.22));
  const padded = new Float32Array(leadPad + normalized.length + tailPad);
  padded.set(normalized, leadPad);
  return padded;
}
