import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { EXAMPLE_IMAGE } from '../config.js';
import { describePlugin, imageArb } from '../suite.fixture.js';
import { loopPointwise } from './pointwise.js';

describePlugin(loopPointwise, {
  result: 'out',
  configs: fc.oneof(
    fc.record({
      image: imageArb(),
      op: fc.constantFrom('negative' as const, 'threshold' as const),
      threshold: fc.integer({ min: 0, max: 255 }),
    }),
    fc.record({
      image: imageArb(1),
      op: fc.constant('binary_invert' as const),
      threshold: fc.integer({ min: 0, max: 255 }),
    }),
  ),
  frameCount: ({ image }) => 3 * image.length * (image[0]?.length ?? 0) + 2,
});

describe('loop.pointwise operations', () => {
  it('threshold r >= T matches the manual example (TASKS.md T5.2)', () => {
    const trace = runPlugin('loop.pointwise', {
      image: EXAMPLE_IMAGE,
      op: 'threshold',
      threshold: 128,
    });
    const out = trace.frames.at(-1)?.grids.find((g) => g.id === 'out')?.data;
    expect(out).toEqual([
      [0, 1, 0],
      [1, 0, 1],
      [0, 0, 1],
    ]);
  });

  it('negative is 255 - r', () => {
    expect(
      loopPointwise.reference({
        image: [
          [0, 255],
          [12, 128],
        ],
        op: 'negative',
        threshold: 0,
      }),
    ).toEqual([
      [255, 0],
      [243, 127],
    ]);
  });

  it('binary_invert flips 0/1 and needs a binary image', () => {
    expect(
      loopPointwise.reference({
        image: [
          [0, 1],
          [1, 0],
        ],
        op: 'binary_invert',
        threshold: 0,
      }),
    ).toEqual([
      [1, 0],
      [0, 1],
    ]);
    expect(
      loopPointwise.configSchema.safeParse({
        image: [
          [0, 2],
          [1, 0],
        ],
        op: 'binary_invert',
        threshold: 0,
      }).success,
    ).toBe(false);
  });

  it('shows position, read and write for each pixel', () => {
    const frames = [
      ...loopPointwise.run({
        image: [
          [0, 1],
          [1, 0],
        ],
        op: 'binary_invert',
        threshold: 0,
      }),
    ];
    expect(frames.slice(1, 4).map((f) => f.line)).toEqual([3, 4, 5]);
    expect(frames[3]?.narration).toBe('Tulis out[0, 0] = 1 - 0 = 1.');
    const negative = [
      ...loopPointwise.run({
        image: [
          [12, 0],
          [0, 0],
        ],
        op: 'negative',
        threshold: 0,
      }),
    ];
    expect(negative[3]?.narration).toBe('Tulis out[0, 0] = 255 - 12 = 243.');
  });
});
