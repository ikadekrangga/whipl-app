import { describe, expect, it } from 'vitest';

import { at, binaryImageSchema, imageSchema, shapeOf } from './config.js';

describe('image config schemas', () => {
  it('accepts 2×2 up to 10×10 integer images within range', () => {
    expect(
      imageSchema.safeParse([
        [0, 255],
        [1, 2],
      ]).success,
    ).toBe(true);
    const big = Array.from({ length: 10 }, () => new Array<number>(10).fill(255));
    expect(imageSchema.safeParse(big).success).toBe(true);
  });

  it.each([
    ['too small', [[1, 2]]],
    ['too large', Array.from({ length: 11 }, () => [0, 0])],
    ['too wide', [new Array<number>(11).fill(0), new Array<number>(11).fill(0)]],
    ['ragged', [[1, 2], [3]]],
    [
      'above 255',
      [
        [256, 0],
        [0, 0],
      ],
    ],
    [
      'negative',
      [
        [-1, 0],
        [0, 0],
      ],
    ],
    [
      'fractional',
      [
        [0.5, 0],
        [0, 0],
      ],
    ],
  ])('rejects an image that is %s', (_, image) => {
    expect(imageSchema.safeParse(image).success).toBe(false);
  });

  it('binary images allow only 0 and 1', () => {
    expect(
      binaryImageSchema.safeParse([
        [0, 1],
        [1, 0],
      ]).success,
    ).toBe(true);
    expect(
      binaryImageSchema.safeParse([
        [0, 2],
        [1, 0],
      ]).success,
    ).toBe(false);
  });

  it('reads shape and values', () => {
    expect(
      shapeOf([
        [1, 2, 3],
        [4, 5, 6],
      ]),
    ).toEqual([2, 3]);
    expect(shapeOf([])).toEqual([0, 0]);
    expect(
      at(
        [
          [1, 2],
          [3, 4],
        ],
        1,
        0,
      ),
    ).toBe(3);
    expect(
      at(
        [
          [1, 2],
          [3, 4],
        ],
        5,
        0,
      ),
    ).toBe(0);
  });
});
