import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin, imageArb } from '../suite.fixture.js';
import { filterRank } from './rank.js';

describePlugin(filterRank, {
  result: 'out',
  configs: fc.record({
    image: imageArb(),
    size: fc.constantFrom(3 as const, 5 as const),
    padding: fc.constantFrom('zero' as const, 'replicate' as const),
    op: fc.constantFrom('median' as const, 'min' as const, 'max' as const),
  }),
  frameCount: ({ image }) => image.length * (image[0]?.length ?? 0) + 2,
});

describe('filter.rank', () => {
  it('median removes salt-and-pepper noise from the default image', () => {
    const out = filterRank.reference(filterRank.defaultConfig);
    expect(out.flat().every((v) => v === 10)).toBe(true);
  });

  it('marks the picked value in the sorted window', () => {
    const image = [
      [1, 2],
      [3, 4],
    ];
    for (const [op, index] of [
      ['min', 0],
      ['median', 4],
      ['max', 8],
    ] as const) {
      const frame = runPlugin('filter.rank', { image, size: 3, padding: 'zero', op }).frames[1];
      const sorted = frame?.grids.find((g) => g.id === 'urut');
      expect(sorted?.data).toEqual([[0, 0, 0, 0, 0, 1, 2, 3, 4]]);
      expect(sorted?.cells).toEqual([{ r: 0, c: index, state: 'match' }]);
    }
  });

  it('min darkens and max brightens', () => {
    const image = [
      [0, 0, 0],
      [0, 255, 0],
      [0, 0, 0],
    ];
    expect(
      filterRank
        .reference({ image, size: 3, padding: 'replicate', op: 'max' })
        .flat()
        .every((v) => v === 255),
    ).toBe(true);
    expect(
      filterRank
        .reference({ image, size: 3, padding: 'replicate', op: 'min' })
        .flat()
        .every((v) => v === 0),
    ).toBe(true);
    const last = runPlugin('filter.rank', {
      image,
      size: 3,
      padding: 'replicate',
      op: 'min',
    }).frames.at(-1);
    expect(last?.narration).toContain('gelap');
  });
});
