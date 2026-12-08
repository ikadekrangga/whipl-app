import fc from 'fast-check';
import { expect, it } from 'vitest';

import { describePlugin, imageArb } from '../suite.fixture.js';
import { loopTraversal } from './traversal.js';

describePlugin(loopTraversal, {
  result: 'urutan',
  configs: fc.record({ image: imageArb() }),
  frameCount: ({ image }) => image.length * (image[0]?.length ?? 0) + 2,
});

it('loop.traversal visits pixels row by row', () => {
  expect(
    loopTraversal.reference({
      image: [
        [9, 9, 9],
        [9, 9, 9],
      ],
    }),
  ).toEqual([
    [0, 1, 2],
    [3, 4, 5],
  ]);
  const frames = [
    ...loopTraversal.run({
      image: [
        [9, 9],
        [9, 9],
      ],
    }),
  ];
  expect(frames.slice(1, -1).map((f) => [f.vars['y'], f.vars['x']])).toEqual([
    ['0', '0'],
    ['0', '1'],
    ['1', '0'],
    ['1', '1'],
  ]);
});
