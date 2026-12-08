import fc from 'fast-check';
import { expect, it } from 'vitest';

import { EXAMPLE_IMAGE } from '../config.js';
import { describePlugin, imageArb } from '../suite.fixture.js';
import { arrayIndexing } from './indexing.js';

describePlugin(arrayIndexing, {
  result: 'nilai',
  configs: imageArb().chain((image) =>
    fc.record({
      image: fc.constant(image),
      y: fc.integer({ min: 0, max: image.length - 1 }),
      x: fc.integer({ min: 0, max: (image[0]?.length ?? 1) - 1 }),
    }),
  ),
  frameCount: () => 4,
});

it('array.indexing reads img[y, x] = row y, column x', () => {
  expect(arrayIndexing.reference({ image: EXAMPLE_IMAGE, y: 1, x: 2 })).toEqual([[255]]);
});

it('array.indexing rejects indices outside the image', () => {
  const { configSchema } = arrayIndexing;
  expect(configSchema.safeParse({ image: EXAMPLE_IMAGE, y: 3, x: 0 }).success).toBe(false);
  expect(configSchema.safeParse({ image: EXAMPLE_IMAGE, y: 0, x: 3 }).success).toBe(false);
});
