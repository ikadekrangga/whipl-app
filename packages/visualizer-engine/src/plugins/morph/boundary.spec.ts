import { expect, it } from 'vitest';

import { describePlugin } from '../suite.fixture.js';
import { morphConfigArb } from './arbitraries.fixture.js';
import { morphBoundary } from './boundary.js';

describePlugin(morphBoundary, {
  result: 'batas',
  configs: morphConfigArb,
  frameCount: ({ image }) => image.length * (image[0]?.length ?? 0) + 2,
});

it('morph.boundary keeps a one-pixel outline of the block', () => {
  const border = morphBoundary.reference(morphBoundary.defaultConfig);
  expect(border.slice(1, 5).map((row) => row.slice(1, 5))).toEqual([
    [1, 1, 1, 1],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
  ]);
});
