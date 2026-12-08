import { MAX_FRAMES } from '@whipl/shared';

import type { Frame, Trace } from './protocol.js';
import { type PluginRegistry, registry as builtins } from './registry.js';

/**
 * Runs a plugin into a Trace. The config is validated first; frames are pulled lazily and
 * the run stops after `maxFrames` with status `step_limit` if the plugin had more.
 * An exception in the plugin becomes status `error` with the frames produced so far.
 */
export function runPlugin(
  type: string,
  config: unknown,
  maxFrames: number = MAX_FRAMES,
  registry: PluginRegistry = builtins,
): Trace {
  const plugin = registry.get(type);
  const trace: Trace = { source: 'builtin', code: plugin.pseudocode, frames: [], status: 'ok' };

  const parsed = plugin.configSchema.safeParse(config);
  if (!parsed.success) {
    trace.status = 'error';
    trace.error = {
      line: null,
      type: 'ConfigError',
      message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
    return trace;
  }

  const frames: Frame[] = trace.frames;
  try {
    const generator = plugin.run(parsed.data);
    for (let step = generator.next(); !step.done; step = generator.next()) {
      if (frames.length === maxFrames) {
        trace.status = 'step_limit';
        generator.return(undefined);
        break;
      }
      frames.push(step.value);
    }
  } catch (error) {
    trace.status = 'error';
    trace.error = {
      line: frames.at(-1)?.line ?? null,
      type: error instanceof Error ? error.name : 'Error',
      message: error instanceof Error ? error.message : String(error),
    };
  }
  return trace;
}
