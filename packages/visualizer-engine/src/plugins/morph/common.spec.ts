import { describe, expect, it } from 'vitest';

import { morphImageSchema, seMatrix, seSchema } from './common.js';

describe('morphology config', () => {
  it('builds square and cross SEs with the origin in the centre', () => {
    expect(seMatrix({ shape: 'square', size: 3 })).toEqual([
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ]);
    expect(seMatrix({ shape: 'cross', size: 5 })).toEqual([
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
      [1, 1, 1, 1, 1],
      [0, 0, 1, 0, 0],
      [0, 0, 1, 0, 0],
    ]);
    const cells = [
      [0, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ];
    expect(seMatrix({ shape: 'custom', cells })).toBe(cells);
  });

  it.each([
    ['size 4', { shape: 'square', size: 4 }],
    [
      'custom 2×2',
      {
        shape: 'custom',
        cells: [
          [1, 1],
          [1, 1],
        ],
      },
    ],
    [
      'custom with a 2',
      {
        shape: 'custom',
        cells: [
          [2, 0, 0],
          [0, 1, 0],
          [0, 0, 0],
        ],
      },
    ],
    [
      'custom without any 1',
      {
        shape: 'custom',
        cells: [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ],
      },
    ],
    ['preset with cells', { shape: 'cross', size: 3, cells: [] }],
  ])('rejects an SE with %s', (_, se) => {
    expect(seSchema.safeParse(se).success).toBe(false);
  });

  it('accepts binary images from 3×3 up to 10×10 only', () => {
    expect(
      morphImageSchema.safeParse([
        [0, 1, 0],
        [1, 1, 1],
        [0, 1, 0],
      ]).success,
    ).toBe(true);
    expect(
      morphImageSchema.safeParse([
        [0, 1],
        [1, 0],
      ]).success,
    ).toBe(false);
    expect(
      morphImageSchema.safeParse([
        [0, 2, 0],
        [1, 1, 1],
        [0, 1, 0],
      ]).success,
    ).toBe(false);
  });
});
