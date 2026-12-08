import type { Frame, GridSnapshot } from '../protocol.js';
import { type PluginRegistry, registry as builtins } from '../registry.js';
import { runPlugin } from '../run.js';

// `pnpm --filter visualizer-engine demo <type> [configJson] [maxFrames]`: prints a plugin's
// frames as text, to check a plugin without the web player. Not exported from the package.

const USAGE = 'usage: demo <type> [configJson] [maxFrames]';

function formatGrid(grid: GridSnapshot): string[] {
  const states = new Map((grid.cells ?? []).map((cell) => [`${cell.r},${cell.c}`, cell.state]));
  const marks: Record<string, string> = {
    current: '*',
    window: '[',
    read: '.',
    written: '+',
    match: '=',
    mismatch: '!',
  };
  const rows = grid.data.map((row, r) =>
    row
      .map((value, c) => {
        const state = states.get(`${r},${c}`);
        const text = String(value ?? '·').padStart(4);
        return state === undefined ? `${text} ` : `${text}${marks[state] ?? '?'}`;
      })
      .join(''),
  );
  return [
    `  ${grid.label ?? grid.id}${grid.dtype ? ` (${grid.dtype})` : ''}`,
    ...rows.map((row) => `   ${row}`),
  ];
}

function formatFrame(frame: Frame, code: string[]): string[] {
  const line = frame.line === null ? '' : `  L${frame.line}: ${code[frame.line - 1] ?? ''}`;
  const vars = Object.entries(frame.vars)
    .map(([name, value]) => `${name}=${value}`)
    .join(' ');
  return [
    `#${frame.index}${frame.phase ? ` [${frame.phase}]` : ''}${line}`,
    ...(frame.narration ? [`  ${frame.narration}`] : []),
    ...(vars ? [`  vars: ${vars}`] : []),
    ...frame.grids.flatMap(formatGrid),
  ];
}

/** Runs the demo; returns the process exit code. */
export function main(
  args: string[],
  write: (text: string) => void,
  registry: PluginRegistry = builtins,
): number {
  const [type, configJson, maxFramesArg] = args;
  if (type === undefined || !registry.has(type)) {
    const types = registry.list().map((plugin) => plugin.type);
    write(`${type === undefined ? USAGE : `unknown type "${type}"`}\n`);
    write(`types: ${types.length > 0 ? types.join(', ') : '(no plugins registered yet)'}\n`);
    return 1;
  }
  let config: unknown = registry.get(type).defaultConfig;
  if (configJson !== undefined) {
    try {
      config = JSON.parse(configJson);
    } catch {
      write('configJson is not valid JSON\n');
      return 1;
    }
  }
  const maxFrames = maxFramesArg === undefined ? undefined : Number(maxFramesArg);
  const trace = runPlugin(type, config, maxFrames, registry);
  for (const frame of trace.frames) write(`${formatFrame(frame, trace.code).join('\n')}\n`);
  write(`status: ${trace.status}, frames: ${trace.frames.length}\n`);
  if (trace.error) write(`error: ${trace.error.type}: ${trace.error.message}\n`);
  return trace.status === 'error' ? 1 : 0;
}
