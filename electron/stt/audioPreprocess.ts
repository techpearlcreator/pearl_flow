export const WHISPER_SAMPLE_RATE = 16000;

/**
 * Cleans, high-pass filters, trims dead silence, and normalizes quiet laptop mic audio
 * so speech recognizers receive crisp voice levels without clipping or hum.
 */
export function preprocessAudioForSpeech(raw: Float32Array): Float32Array | null {
  if (raw.length < WHISPER_SAMPLE_RATE * 0.15) return null;

  // 1. Remove DC offset
  let mean = 0;
  for (let i = 0; i < raw.length; i += 1) {
    mean += raw[i];
  }
  mean /= raw.length;

  // 2. 1-pole ~80Hz high-pass filter to remove laptop fan / AC hum
  const filtered = new Float32Array(raw.length);
  const alpha = 0.969;
  let prevX = 0;
  let prevY = 0;
  let peak = 0;
  let sumSq = 0;

  for (let i = 0; i < raw.length; i += 1) {
    const x = raw[i] - mean;
    const y = alpha * (prevY + x - prevX);
    prevX = x;
    prevY = y;
    filtered[i] = y;
    const abs = Math.abs(y);
    if (abs > peak) peak = abs;
    sumSq += y * y;
  }

  const rms = Math.sqrt(sumSq / filtered.length);
  if (peak < 0.002 && rms < 0.0003) {
    return null;
  }

  // 3. Trim leading and trailing dead silence using 20ms energy frames (keep 250ms padding)
  const frameLen = 320;
  const speechThreshold = Math.max(0.002, rms * 0.35);
  let firstSpeechSample = 0;
  let lastSpeechSample = filtered.length;

  for (let start = 0; start + frameLen <= filtered.length; start += frameLen) {
    let frameSq = 0;
    for (let j = start; j < start + frameLen; j += 1) {
      frameSq += filtered[j] * filtered[j];
    }
    if (Math.sqrt(frameSq / frameLen) >= speechThreshold) {
      firstSpeechSample = Math.max(0, start - WHISPER_SAMPLE_RATE * 0.25);
      break;
    }
  }

  for (let end = filtered.length; end - frameLen >= 0; end -= frameLen) {
    let frameSq = 0;
    for (let j = end - frameLen; j < end; j += 1) {
      frameSq += filtered[j] * filtered[j];
    }
    if (Math.sqrt(frameSq / frameLen) >= speechThreshold) {
      lastSpeechSample = Math.min(filtered.length, end + WHISPER_SAMPLE_RATE * 0.25);
      break;
    }
  }

  const trimmed =
    lastSpeechSample - firstSpeechSample >= WHISPER_SAMPLE_RATE * 0.15
      ? filtered.subarray(firstSpeechSample, lastSpeechSample)
      : filtered;

  // 4. Auto-gain normalize quiet microphones up to 0.65 peak (capped at 16x gain)
  let trimmedPeak = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const abs = Math.abs(trimmed[i]);
    if (abs > trimmedPeak) trimmedPeak = abs;
  }

  if (trimmedPeak > 0 && trimmedPeak < 0.55) {
    const gain = Math.min(16, 0.65 / trimmedPeak);
    const out = new Float32Array(trimmed.length);
    for (let i = 0; i < trimmed.length; i += 1) {
      out[i] = Math.max(-0.98, Math.min(0.98, trimmed[i] * gain));
    }
    return out;
  }

  return trimmed === filtered ? filtered : new Float32Array(trimmed);
}
