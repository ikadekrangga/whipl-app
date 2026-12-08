import type { Grid } from '../../helpers/grid.js';

// Default inputs of the S3 lessons (7×7, US-04 AC1).

/** A 4×4 block plus one noise pixel at (3, 6). */
export const BLOCK_IMAGE: Grid = [
  [0, 0, 0, 0, 0, 0, 0],
  [0, 1, 1, 1, 1, 0, 0],
  [0, 1, 1, 1, 1, 0, 0],
  [0, 1, 1, 1, 1, 0, 1],
  [0, 1, 1, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0],
];

/** An object with a one-pixel hole at (3, 3) and a notch at (5, 2). */
export const CRACKED_IMAGE: Grid = [
  [0, 0, 0, 0, 0, 0, 0],
  [0, 1, 1, 1, 1, 1, 0],
  [0, 1, 1, 1, 1, 1, 0],
  [0, 1, 1, 0, 1, 1, 0],
  [0, 1, 1, 1, 1, 1, 0],
  [0, 1, 0, 1, 1, 1, 0],
  [0, 0, 0, 0, 0, 0, 0],
];

/** A ring whose 3×3 inside is a hole. */
export const RING_IMAGE: Grid = [
  [0, 0, 0, 0, 0, 0, 0],
  [0, 1, 1, 1, 1, 1, 0],
  [0, 1, 0, 0, 0, 1, 0],
  [0, 1, 0, 0, 0, 1, 0],
  [0, 1, 0, 0, 0, 1, 0],
  [0, 1, 1, 1, 1, 1, 0],
  [0, 0, 0, 0, 0, 0, 0],
];
