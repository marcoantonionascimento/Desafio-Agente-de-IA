import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

const rawArgs = process.argv.slice(2);
let port = '3000';

for (let i = 0; i < rawArgs.length; i += 1) {
  const arg = rawArgs[i];
  if (arg.startsWith('--port=')) {
    port = arg.slice('--port='.length) || '3000';
  } else if ((arg === '-p' || arg === '--port') && rawArgs[i + 1]) {
    port = rawArgs[i + 1];
    i += 1;
  }
}

function isPortOpen(targetPort) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port: Number(targetPort) || 3000 });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      resolve(false);
    });
  });
}

const lockPath = path.resolve(process.cwd(), '.next', 'dev', 'lock');
if (fs.existsSync(lockPath) && !(await isPortOpen(port))) {
  try {
    fs.rmSync(lockPath, { force: true });
  } catch {
    // Ignore lock cleanup failure
  }
}

const nextBin = path.resolve(process.cwd(), 'node_modules', '.bin', 'next');
const child = spawn(nextBin, ['dev', '-p', port, '-H', '0.0.0.0'], {
  stdio: 'inherit',
  env: process.env,
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    child.kill(signal);
  });
}

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
