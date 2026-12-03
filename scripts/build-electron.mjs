import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('dist-electron');
fs.mkdirSync(outDir, { recursive: true });

const sharedConfig = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  sourcemap: true,
  external: [
    'electron',
    'uiohook-napi',
    'koffi',
    '@huggingface/transformers',
    'onnxruntime-node',
    'sharp',
  ],
};

await Promise.all([
  esbuild.build({
    ...sharedConfig,
    entryPoints: ['electron/main.ts'],
    outfile: 'dist-electron/main.cjs',
  }),
  esbuild.build({
    ...sharedConfig,
    entryPoints: ['electron/preload.ts'],
    outfile: 'dist-electron/preload.cjs',
  }),
  esbuild.build({
    ...sharedConfig,
    entryPoints: ['electron/stt/whisperWorker.ts'],
    outfile: 'dist-electron/whisperWorker.cjs',
  }),
]);

console.log('Built Electron main, preload, and whisperWorker to dist-electron/');
