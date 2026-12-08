import fc from 'fast-check';
import { expect, it } from 'vitest';

import { describePlugin, imageArb } from '../suite.fixture.js';
import { arrayPadding } from './padding.js';

describePlugin(arrayPadding, {
  result: 'pad',
  configs: fc.record({
    image: imageArb(),
    size: fc.integer({ min: 1, max: 3 }),
    mode: fc.constantFrom('zero' as const, 'replicate' as const),
  }),
  frameCount: ({ image, size }) => image.length + 2 * size + 2,
});

it('array.padding replicate copies the nearest edge value', () => {
  expect(
    arrayPadding.reference({
      image: [
        [1, 2],
        [3, 4],
      ],
      size: 1,
      mode: 'replicate',
    }),
  ).toEqual([
    [1, 1, 2, 2],
    [1, 1, 2, 2],
    [3, 3, 4, 4],
    [3, 3, 4, 4],
  ]);
});

it('array.padding narrates the border rows of replicate mode', () => {
  const frames = [
    ...arrayPadding.run({
      image: [
        [1, 2],
        [3, 4],
      ],
      size: 1,
      mode: 'replicate',
    }),
  ];
  expect(frames[1]?.narration).toContain('mengulang baris 0');
  expect(frames[4]?.narration).toContain('mengulang baris 1');
  expect(frames[2]?.narration).toContain('mengulang nilai tepi');
});

it('array.padding limits the border to 1–3', () => {
  const image = [
    [1, 2],
    [3, 4],
  ];
  expect(arrayPadding.configSchema.safeParse({ image, size: 0, mode: 'zero' }).success).toBe(false);
  expect(arrayPadding.configSchema.safeParse({ image, size: 4, mode: 'zero' }).success).toBe(false);
});
