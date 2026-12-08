import type { z } from 'zod';

import type { Frame } from './protocol.js';

/**
 * One built-in visualizer type (SYSTEM_ARCHITECTURE.md §5.2), one module under
 * `src/plugins/<group>/<name>.ts`.
 */
export interface VisualizerPlugin<C> {
  /** e.g. "morph.erosion". */
  type: string;
  /** Display name in Indonesian, shown in the CMS (GET /admin/visualizer-types). */
  title: string;
  /** Raise when the config schema changes. */
  version: number;
  /** Used by the CMS (→ JSON Schema) and to validate configs in the API. */
  configSchema: z.ZodType<C>;
  defaultConfig: C;
  /** Lines shown in the code panel; Frame.line points into them (1-based). */
  pseudocode: string[];
  /** Reference implementation: the last frame must show this result (tests). */
  reference(config: C): number[][];
  /** Produces the frames one by one; consumed lazily by runPlugin. */
  run(config: C): Generator<Frame>;
}

/** Identity helper that keeps the config type of a plugin literal. */
export function definePlugin<C>(plugin: VisualizerPlugin<C>): VisualizerPlugin<C> {
  return plugin;
}
