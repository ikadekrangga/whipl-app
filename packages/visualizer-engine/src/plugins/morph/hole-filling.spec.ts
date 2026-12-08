import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { binaryImageArb } from './arbitraries.fixture.js';
import { morphHoleFilling } from './hole-filling.js';
import { RING_IMAGE } from './images.js';
import { backgroundDistances } from './reference.js';

const configArb = binaryImageArb
  .filter((image) => image.some((row) => row.includes(0)))
  .chain((image) => {
    const zeros = image.flatMap((row, y) => row.flatMap((v, x) => (v === 0 ? [{ y, x }] : [])));
    return fc.record({
      image: fc.constant(image),
      seed: fc.constantFrom(...zeros),
      maxIterations: fc.integer({ min: 1, max: 30 }),
    });
  });

describePlugin(morphHoleFilling, {
  result: 'hasil',
  configs: configArb,
  // One frame per iteration; the iteration that changes nothing (max distance + 1) ends it.
  frameCount: ({ image, seed, maxIterations }) => {
    const farthest = Math.max(...backgroundDistances(image, seed.y, seed.x).values());
    return Math.min(maxIterations, farthest + 1) + 2;
  },
});

describe('morph.hole_filling', () => {
  it('fills the ring hole and stops when X no longer changes', () => {
    const trace = runPlugin('morph.hole_filling', morphHoleFilling.defaultConfig);
    expect(trace.frames.at(-1)?.grids.find((g) => g.id === 'hasil')?.data).toEqual(
      RING_IMAGE.map((row, y) => row.map((v, x) => (y >= 1 && y <= 5 && x >= 1 && x <= 5 ? 1 : v))),
    );
    expect(trace.frames.at(-2)?.line).toBe(4);
    expect(trace.frames.at(-2)?.narration).toContain('tidak berubah');
  });

  it('respects the iteration limit', () => {
    const trace = runPlugin('morph.hole_filling', {
      ...morphHoleFilling.defaultConfig,
      maxIterations: 1,
    });
    expect(trace.frames).toHaveLength(3);
    expect(trace.frames.at(-1)?.narration).toContain('Batas 1 iterasi');
  });

  it('needs a background seed', () => {
    expect(
      morphHoleFilling.configSchema.safeParse({
        ...morphHoleFilling.defaultConfig,
        seed: { y: 1, x: 1 },
      }).success,
    ).toBe(false);
  });
});
