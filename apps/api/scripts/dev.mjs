// Development runner: recompile on change (tsc --watch) and restart the server and the
// worker (email queue, cleanup) when dist changes (node --watch). The server starts after the first compile so startup does not
// trigger a burst of restarts. No extra dependencies needed.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const children = [];

function stopAll(code) {
  for (const child of children) child.kill();
  process.exit(code ?? 0);
}

const compiler = spawn(
  process.execPath,
  [tsc, '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'],
  { stdio: ['ignore', 'pipe', 'inherit'] },
);
children.push(compiler);
compiler.on('exit', stopAll);

compiler.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  if (children.length === 1 && /Found 0 errors/.test(String(chunk))) {
    for (const entry of ['dist/main.js', 'dist/worker.js']) {
      const child = spawn(
        process.execPath,
        ['--env-file-if-exists=../../.env', '--watch-path=dist', entry],
        { stdio: 'inherit' },
      );
      children.push(child);
      child.on('exit', stopAll);
    }
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stopAll(0));
