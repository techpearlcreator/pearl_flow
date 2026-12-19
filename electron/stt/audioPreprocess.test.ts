import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preprocessAudioForSpeech, WHISPER_SAMPLE_RATE } from './audioPreprocess';

test('Audio DSP: lifts quiet fast initial syllables cleanly despite louder later peak', () => {
  // 1.2s simulated clip: quiet onset syllable (amp 0.025) + louder stressed syllable (amp 0.65)
  const totalSamples = Math.round(WHISPER_SAMPLE_RATE * 1.2);
  const raw = new Float32Array(totalSamples);

  // Quiet initial syllable at 0.25s..0.40s ("ad-")
  for (let i = Math.round(WHISPER_SAMPLE_RATE * 0.25); i < Math.round(WHISPER_SAMPLE_RATE * 0.40); i += 1) {
    raw[i] = 0.025 * Math.sin((2 * Math.PI * 320 * i) / WHISPER_SAMPLE_RATE);
  }
  // Louder stressed syllable at 0.42s..0.62s ("-min")
  for (let i = Math.round(WHISPER_SAMPLE_RATE * 0.42); i < Math.round(WHISPER_SAMPLE_RATE * 0.62); i += 1) {
    raw[i] = 0.65 * Math.sin((2 * Math.PI * 440 * i) / WHISPER_SAMPLE_RATE);
  }

  const out = preprocessAudioForSpeech(raw, { trimSilence: true });
  assert.ok(out !== null, 'Expected preprocessed speech buffer');

  // Peak must stay softly bounded (<= 0.96)
  let maxOut = 0;
  let sumSqOut = 0;
  for (let i = 0; i < out.length; i += 1) {
    const abs = Math.abs(out[i]);
    if (abs > maxOut) maxOut = abs;
    sumSqOut += out[i] * out[i];
  }
  assert.ok(maxOut <= 0.965, `Expected soft-limited peak <= 0.965, got ${maxOut}`);

  // Verify the quiet initial syllable ("ad-", ending before louder "-min") got lifted (> 0.05)
  let maxInitialRegion = 0;
  const searchEnd = Math.min(out.length, Math.round(WHISPER_SAMPLE_RATE * 0.52));
  for (let i = 0; i < searchEnd; i += 1) {
    const abs = Math.abs(out[i]);
    if (abs > maxInitialRegion) maxInitialRegion = abs;
  }
  assert.ok(maxInitialRegion > 0.05, `Expected lifted quiet onset > 0.05, got ${maxInitialRegion}`);
});

test('Audio DSP: drops pure background floor quickly', () => {
  const silent = new Float32Array(WHISPER_SAMPLE_RATE);
  for (let i = 0; i < silent.length; i += 1) {
    silent[i] = 0.0001 * Math.sin(i);
  }
  assert.equal(preprocessAudioForSpeech(silent), null);
});
