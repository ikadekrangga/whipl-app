import { MAX_FRAMES } from '@whipl/shared';

import type { Trace } from './protocol.js';
import { type PluginRegistry, registry as builtins } from './registry.js';
import { runTrace } from './run-trace.js';

/** runTrace for a registered type, by default from the built-in registry. */
export function runPlugin(
  type: string,
  config: unknown,
  maxFrames: number = MAX_FRAMES,
  registry: PluginRegistry = builtins,
): Trace {
  return runTrace(registry.get(type), config, maxFrames);
}
