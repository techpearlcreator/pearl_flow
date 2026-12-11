import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { preprocessAudioForSpeech, WHISPER_SAMPLE_RATE } from './audioPreprocess';
import { resolveLiveModelId, WhisperManager } from './whisperManager';
import type { WhisperStatus } from '../shared/types';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pearlflow-stt-test-'));
const mockWorkerPath = path.join(tmpDir, 'mockWorker.cjs');

// Minimal real worker_threads worker simulating primary (slow) vs live (fast) lanes
fs.writeFileSync(
  mockWorkerPath,
  `
const { parentPort, workerData } = require('node:worker_threads');
const role = (workerData && workerData.role) || 'primary';

parentPort.on('message', (req) => {
  if (req.type === 'init') {
    if (!workerData || !workerData.quiet) {
      parentPort.postMessage({
        type: 'status',
        status: {
          state: 'ready',
          modelId: req.modelId,
          progress: 100,
          message: 'Mock ready',
          isCached: true,
        },
      });
    }
    parentPort.postMessage({ id: req.id, ok: true });
    return;
  }

  if (req.type === 'transcribe') {
    const delayMs = role === 'live' ? 20 : 120;
    setTimeout(() => {
      const promptTag = req.initialPrompt ? ':prompt' : '';
      parentPort.postMessage({
        id: req.id,
        ok: true,
        text: role + ':' + req.modelId + ':' + req.priority + ':' + req.audio.length + promptTag,
      });
    }, delayMs);
  }
});
`,
  'utf8'
);

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('resolveLiveModelId maps primary models to matching tiny counterparts', () => {
  assert.equal(resolveLiveModelId('onnx-community/whisper-base.en'), 'onnx-community/whisper-tiny.en');
  assert.equal(resolveLiveModelId('onnx-community/whisper-small.en'), 'onnx-community/whisper-tiny.en');
  assert.equal(resolveLiveModelId('onnx-community/whisper-tiny.en'), 'onnx-community/whisper-tiny.en');
  assert.equal(resolveLiveModelId('onnx-community/whisper-base'), 'onnx-community/whisper-tiny');
  assert.equal(resolveLiveModelId('onnx-community/whisper-small'), 'onnx-community/whisper-tiny');
});

test('preprocessAudioForSpeech uses shorter padding in fastPadding mode and drops silence', () => {
  const silent = new Float32Array(WHISPER_SAMPLE_RATE);
  assert.equal(preprocessAudioForSpeech(silent, { trimSilence: true, fastPadding: true }), null);

  const tone = new Float32Array(WHISPER_SAMPLE_RATE * 0.5);
  for (let i = 0; i < tone.length; i += 1) {
    tone[i] = 0.2 * Math.sin((2 * Math.PI * 440 * i) / WHISPER_SAMPLE_RATE);
  }
  const fastOut = preprocessAudioForSpeech(tone, { trimSilence: true, fastPadding: true });
  const fullOut = preprocessAudioForSpeech(tone, { trimSilence: true, fastPadding: false });
  assert.ok(fastOut && fullOut);
  assert.ok(fastOut.length < fullOut.length);
});

test('WhisperManager defaults to Exact Live mode (primary model + initialPrompt for interim)', async () => {
  const cacheDir = path.join(tmpDir, 'models-cache-exact');
  const manager = new WhisperManager({
    workerPath: mockWorkerPath,
    cacheDir,
    initialModelId: 'onnx-community/whisper-base.en',
    onStatusChange: () => undefined,
  });

  try {
    await manager.initModel('onnx-community/whisper-base.en');
    assert.equal(manager.isLiveEngineReady(), true);

    const exactInterim = await manager.transcribe(
      new Float32Array(4800).fill(0.1),
      'onnx-community/whisper-base.en',
      'en-US',
      'interim',
      'FastAPI, Pearlflow'
    );
    assert.equal(exactInterim, 'primary:onnx-community/whisper-base.en:interim:4800:prompt');
  } finally {
    manager.dispose();
  }
});

test('WhisperManager runs interim on dedicated live lane concurrently when dualEngineEnabled is true', async () => {
  const statuses: WhisperStatus[] = [];
  const cacheDir = path.join(tmpDir, 'models-cache');
  const manager = new WhisperManager({
    workerPath: mockWorkerPath,
    cacheDir,
    initialModelId: 'onnx-community/whisper-base.en',
    dualEngineEnabled: true,
    onStatusChange: (status) => statuses.push(status),
  });

  try {
    const status = await manager.initModel('onnx-community/whisper-base.en');
    assert.equal(status.state, 'ready');
    // Wait deterministically for silent background warm-up of live lane
    for (let i = 0; i < 40 && !manager.isLiveEngineReady(); i += 1) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(manager.isLiveEngineReady(), true);
    assert.equal(statuses.length, 1);
    assert.equal(statuses[0].modelId, 'onnx-community/whisper-base.en');

    const audioChunk = new Float32Array(8000).fill(0.1);
    const audioLive = new Float32Array(3200).fill(0.1);

    const chunkPromise = manager.transcribe(audioChunk, 'onnx-community/whisper-base.en', 'en-US', 'chunk');
    const interimPromise = manager.transcribe(audioLive, 'onnx-community/whisper-base.en', 'en-US', 'interim');

    const interimResult = await interimPromise;
    assert.equal(interimResult, 'live:onnx-community/whisper-tiny.en:interim:3200');

    const chunkResult = await chunkPromise;
    assert.equal(chunkResult, 'primary:onnx-community/whisper-base.en:chunk:8000');
  } finally {
    manager.dispose();
  }
});

test('WhisperManager replaces stale queued interim snapshots with latest audio in Dual-Engine mode', async () => {
  const cacheDir = path.join(tmpDir, 'models-cache-2');
  const manager = new WhisperManager({
    workerPath: mockWorkerPath,
    cacheDir,
    initialModelId: 'onnx-community/whisper-base.en',
    dualEngineEnabled: true,
    onStatusChange: () => undefined,
  });

  try {
    await manager.initModel('onnx-community/whisper-base.en');
    for (let i = 0; i < 40 && !manager.isLiveEngineReady(); i += 1) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(manager.isLiveEngineReady(), true);

    const p1 = manager.transcribe(new Float32Array(1000).fill(0.1), 'onnx-community/whisper-base.en', 'en-US', 'interim');
    const p2 = manager.transcribe(new Float32Array(2000).fill(0.1), 'onnx-community/whisper-base.en', 'en-US', 'interim');
    const p3 = manager.transcribe(new Float32Array(3000).fill(0.1), 'onnx-community/whisper-base.en', 'en-US', 'interim');

    const [r1, r2, r3] = await Promise.all([p1, p2, p3]);
    assert.equal(r1, 'live:onnx-community/whisper-tiny.en:interim:1000');
    assert.equal(r2, '');
    assert.equal(r3, 'live:onnx-community/whisper-tiny.en:interim:3000');
  } finally {
    manager.dispose();
  }
});
