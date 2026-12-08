import { z } from 'zod';

import { type Grid, rotate180 } from '../../helpers/grid.js';

// Kernels for Series S2 (PRD FR-03: real values −99..99; TASKS.md T5.3: 3×3 or 5×5).

export const KERNEL_SIZES = [3, 5] as const;

const kernelValue = z
  .number()
  .min(-99, { error: 'Nilai kernel minimal -99' })
  .max(99, { error: 'Nilai kernel maksimal 99' });

/** A square 3×3 or 5×5 kernel. */
export const kernelSchema: z.ZodType<Grid> = z
  .array(z.array(kernelValue))
  .refine(
    (rows) =>
      (KERNEL_SIZES as readonly number[]).includes(rows.length) &&
      rows.every((r) => r.length === rows.length),
    { error: 'Kernel harus 3×3 atau 5×5' },
  );

/** The S2 lesson presets (PRD §5.2 lesson 3). */
export const KERNEL_PRESETS = {
  mean: Array.from({ length: 3 }, () => new Array<number>(3).fill(1 / 9)),
  gaussian: [
    [1 / 16, 2 / 16, 1 / 16],
    [2 / 16, 4 / 16, 2 / 16],
    [1 / 16, 2 / 16, 1 / 16],
  ],
  sobel_x: [
    [-1, 0, 1],
    [-2, 0, 2],
    [-1, 0, 1],
  ],
  sobel_y: [
    [-1, -2, -1],
    [0, 0, 0],
    [1, 2, 1],
  ],
  laplacian: [
    [0, 1, 0],
    [1, -4, 1],
    [0, 1, 0],
  ],
} satisfies Record<string, Grid>;

/** True when rotating by 180° leaves the kernel unchanged: correlation = convolution. */
export const isSymmetric180 = (k: Grid): boolean =>
  rotate180(k).every((row, r) => row.every((v, c) => v === k[r]?.[c]));

/** Drops floating-point noise (0.30000000000000004 → 0.3) so grids stay readable. */
export const tidy = (v: number): number => {
  const t = Math.round(v * 1e4) / 1e4;
  return t === 0 ? 0 : t; // no -0
};

/** Optional clip to the uint8 range: round, then limit to 0–255. */
export const toOutput = (sum: number, clip: boolean): number =>
  clip ? Math.min(255, Math.max(0, Math.round(sum))) : tidy(sum);

/** 5×5 test image with a vertical edge (S2 default input). */
export const EDGE_IMAGE: Grid = Array.from({ length: 5 }, () => [10, 10, 10, 200, 200]);
