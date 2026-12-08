import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Grid } from '../helpers/grid.js';
import type { VisualizerPlugin } from '../plugin.js';
import { traceSchema } from '../protocol.js';
import { runPlugin } from '../run.js';
import { MAX_SIZE, MIN_SIZE } from './config.js';

/** Random rectangular H×W image, 2 ≤ H, W ≤ 10, values in [0, max]. */
export const imageArb = (max = 255): fc.Arbitrary<Grid> =>
  fc
    .record({
      h: fc.integer({ min: MIN_SIZE, max: MAX_SIZE }),
      w: fc.integer({ min: MIN_SIZE, max: MAX_SIZE }),
    })
    .chain(({ h, w }) =>
      fc.array(fc.array(fc.integer({ min: 0, max }), { minLength: w, maxLength: w }), {
        minLength: h,
        maxLength: h,
      }),
    );

interface Suite<C> {
  /** Id of the grid whose final state equals reference(config). */
  result: string;
  /** Generates valid configs (fast-check runs 200 of them). */
  configs: fc.Arbitrary<C>;
  /** Expected number of frames. */
  frameCount: (config: C) => number;
}

/**
 * The tests every plugin must pass (DEVELOPMENT_GUIDELINES.md §8): reference equality for the
 * default config and 200 random configs, the frame-count formula, a valid trace, and snapshots
 * of the first, middle and last frame.
 */
export function describePlugin<C>(plugin: VisualizerPlugin<C>, suite: Suite<C>): void {
  const check = (config: C): void => {
    const trace = runPlugin(plugin.type, config);
    expect(trace.status).toBe('ok');
    expect(trace.frames).toHaveLength(suite.frameCount(config));
    trace.frames.forEach((frame, i) => {
      expect(frame.index).toBe(i);
    });
    const last = trace.frames.at(-1)?.grids.find((g) => g.id === suite.result);
    expect(last?.data).toEqual(plugin.reference(config));
  };

  describe(plugin.type, () => {
    it('accepts its default config', () => {
      expect(plugin.configSchema.parse(plugin.defaultConfig)).toEqual(plugin.defaultConfig);
    });

    it('matches reference() and the frame formula for the default config', () => {
      check(plugin.defaultConfig);
    });

    it('matches reference() and the frame formula for 200 random configs', () => {
      fc.assert(
        fc.property(suite.configs, (config) => {
          expect(plugin.configSchema.safeParse(config).success).toBe(true);
          check(config);
        }),
        { numRuns: 200 },
      );
    });

    it('produces a trace valid against the frame protocol', () => {
      const trace = runPlugin(plugin.type, plugin.defaultConfig);
      expect(traceSchema.parse(trace)).toEqual(trace);
      for (const frame of trace.frames) {
        if (frame.line !== null) expect(frame.line).toBeLessThanOrEqual(plugin.pseudocode.length);
      }
    });

    it('keeps frames 0, middle and last stable', () => {
      const { frames } = runPlugin(plugin.type, plugin.defaultConfig);
      expect(frames[0]).toMatchSnapshot('first');
      expect(frames[Math.floor(frames.length / 2)]).toMatchSnapshot('middle');
      expect(frames.at(-1)).toMatchSnapshot('last');
    });
  });
}
