import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 用法: node scripts/runPy.mjs [--env KEY=VALUE ...] -m module [args...]
const args = process.argv.slice(2);
const env = Object.assign({}, process.env);
while (args[0] === '--env') {
  const [key, ...rest] = args[1].split('=');
  env[key] = rest.join('=');
  args.splice(0, 2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let python = path.join(root, 'venv', 'bin', 'python');
if (process.platform === 'win32') python = path.join(root, 'venv', 'Scripts', 'python.exe');

if (!existsSync(python)) {
  console.error(`[runPy] venv not found: ${python}\nrun: pnpm run venv && pnpm run install`);
  process.exit(1);
}

const child = spawn(python, args, { stdio: 'inherit', cwd: root, env });
child.on('exit', (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code ?? 0);
});
