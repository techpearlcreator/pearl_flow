import { spawn } from 'node:child_process';
import waitOn from 'wait-on';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

// 1. Bundle Electron TypeScript sources
const buildProc = spawn(npmCmd, ['run', 'build:electron'], {
  stdio: 'inherit',
  shell: isWin,
});

await new Promise((resolve, reject) => {
  buildProc.on('exit', (code) => {
    if (code === 0) resolve();
    else reject(new Error(`build:electron exited with code ${code}`));
  });
});

// 2. Start Vite dev server
const viteProc = spawn(npmCmd, ['run', 'dev'], {
  stdio: 'inherit',
  shell: isWin,
});

// 3. Wait for Vite server and launch Electron
await waitOn({ resources: ['http://localhost:3000'], timeout: 30000 });

const electronBin = isWin
  ? 'node_modules\\.bin\\electron.cmd'
  : 'node_modules/.bin/electron';

const electronProc = spawn(electronBin, ['.'], {
  stdio: 'inherit',
  shell: isWin,
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: 'http://localhost:3000',
  },
});

const shutdown = () => {
  if (!viteProc.killed) viteProc.kill();
  if (!electronProc.killed) electronProc.kill();
};

electronProc.on('exit', (code) => {
  shutdown();
  process.exit(code ?? 0);
});

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
