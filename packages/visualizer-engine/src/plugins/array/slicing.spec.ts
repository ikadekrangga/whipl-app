import fc from 'fast-check';
import { expect, it } from 'vitest';

import { EXAMPLE_IMAGE } from '../config.js';
import { describePlugin, imageArb } from '../suite.fixture.js';
import { arraySlicing } from './slicing.js';

/** Two distinct bounds a < b within [0, n]. */
const range = (n: number): fc.Arbitrary<[number, number]> =>
  fc
    .uniqueArray(fc.integer({ min: 0, max: n }), { minLength: 2, maxLength: 2 })
    .map(([a = 0, b = 1]) => [Math.min(a, b), Math.max(a, b)]);

describePlugin(arraySlicing, {
  result: 'win',
  configs: imageArb().chain((image) =>
    fc
      .tuple(range(image.length), range(image[0]?.length ?? 2))
      .map(([[y0, y1], [x0, x1]]) => ({ image, y0, y1, x0, x1 })),
  ),
  frameCount: ({ y0, y1 }) => y1 - y0 + 2,
});

it('array.slicing excludes the end index', () => {
  expect(arraySlicing.reference({ image: EXAMPLE_IMAGE, y0: 0, y1: 2, x0: 1, x1: 3 })).toEqual([
    [200, 45],
    [90, 255],
  ]);
});

it('array.slicing rejects empty or out-of-range slices', () => {
  const { configSchema } = arraySlicing;
  const base = { image: EXAMPLE_IMAGE, y0: 0, y1: 2, x0: 0, x1: 2 };
  expect(configSchema.safeParse({ ...base, y1: 0 }).success).toBe(false);
  expect(configSchema.safeParse({ ...base, y1: 4 }).success).toBe(false);
  expect(configSchema.safeParse({ ...base, x0: 2 }).success).toBe(false);
  expect(configSchema.safeParse({ ...base, x1: 4 }).success).toBe(false);
});
