// Development runner: compile once, then recompile on change (tsc --watch) and restart
// the server when dist changes (node --watch). No extra dependencies needed.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const tscArgs = [tsc, '-p', 'tsconfig.build.json'];

const initial = spawnSync(process.execPath, tscArgs, { stdio: 'inherit' });
if (initial.status !== 0) process.exit(initial.status ?? 1);

const children = [
  spawn(process.execPath, [...tscArgs, '--watch', '--preserveWatchOutput'], { stdio: 'inherit' }),
  spawn(
    process.execPath,
    ['--env-file-if-exists=../../.env', '--watch-path=dist', 'dist/main.js'],
    { stdio: 'inherit' },
  ),
];

for (const child of children) {
  child.on('exit', (code) => {
    for (const other of children) other.kill();
    process.exit(code ?? 0);
  });
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => children.forEach((child) => child.kill(signal)));
}
