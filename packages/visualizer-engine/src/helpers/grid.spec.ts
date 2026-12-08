import { describe, expect, it } from 'vitest';

import { cellsOf, clone, pad, rotate180, window, zeros } from './grid.js';

const img = [
  [1, 2, 3],
  [4, 5, 6],
];

describe('pad', () => {
  it('zero: adds a border of zeros', () => {
    expect(pad(img, 1, 'zero')).toEqual([
      [0, 0, 0, 0, 0],
      [0, 1, 2, 3, 0],
      [0, 4, 5, 6, 0],
      [0, 0, 0, 0, 0],
    ]);
  });

  it('replicate: repeats the nearest edge value (numpy mode="edge")', () => {
    expect(pad(img, 2, 'replicate')).toEqual([
      [1, 1, 1, 2, 3, 3, 3],
      [1, 1, 1, 2, 3, 3, 3],
      [1, 1, 1, 2, 3, 3, 3],
      [4, 4, 4, 5, 6, 6, 6],
      [4, 4, 4, 5, 6, 6, 6],
      [4, 4, 4, 5, 6, 6, 6],
    ]);
  });

  it('size 0 returns an equal copy, not the same array', () => {
    const copy = pad(img, 0, 'zero');
    expect(copy).toEqual(img);
    expect(copy).not.toBe(img);
  });

  it('rejects a negative or fractional size and a ragged or empty grid', () => {
    expect(() => pad(img, -1, 'zero')).toThrow(RangeError);
    expect(() => pad(img, 1.5, 'zero')).toThrow(RangeError);
    expect(() => pad([[1, 2], [3]], 1, 'zero')).toThrow(RangeError);
    expect(() => pad([], 1, 'zero')).toThrow(RangeError);
    expect(() => pad([[]], 1, 'zero')).toThrow(RangeError);
  });
});

describe('window', () => {
  it('copies img[y:y+h, x:x+w]', () => {
    expect(window(img, 0, 1, 2, 2)).toEqual([
      [2, 3],
      [5, 6],
    ]);
    const w = window(img, 0, 0, 1, 1);
    w[0]![0] = 99; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    expect(img[0]?.[0]).toBe(1);
  });

  it('rejects windows outside the grid', () => {
    expect(() => window(img, 1, 1, 2, 2)).toThrow(RangeError);
    expect(() => window(img, -1, 0, 1, 1)).toThrow(RangeError);
    expect(() => window(img, 0, 0, 0, 1)).toThrow(RangeError);
  });
});

describe('rotate180', () => {
  it('flips both axes; twice is the identity', () => {
    const k = [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ];
    expect(rotate180(k)).toEqual([
      [9, 8, 7],
      [6, 5, 4],
      [3, 2, 1],
    ]);
    expect(rotate180(rotate180(k))).toEqual(k);
    expect(k[0]).toEqual([1, 2, 3]); // input unchanged
  });
});

describe('cellsOf', () => {
  it('lists the cells of an h×w block, row by row', () => {
    expect(cellsOf('window', 1, 2, 2, 2)).toEqual([
      { r: 1, c: 2, state: 'window' },
      { r: 1, c: 3, state: 'window' },
      { r: 2, c: 2, state: 'window' },
      { r: 2, c: 3, state: 'window' },
    ]);
    expect(cellsOf('current', 0, 0)).toEqual([{ r: 0, c: 0, state: 'current' }]);
  });
});

describe('zeros and clone', () => {
  it('zeros builds independent rows; clone is deep', () => {
    const z = zeros(2, 3);
    expect(z).toEqual([
      [0, 0, 0],
      [0, 0, 0],
    ]);
    z[0]![0] = 1; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    expect(z[1]?.[0]).toBe(0);
    const c = clone(img);
    c[0]![0] = 9; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    expect(img[0]?.[0]).toBe(1);
  });
});
