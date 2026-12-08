import { z } from 'zod';

import type { Grid } from '../helpers/grid.js';

// Config building blocks shared by the plugins (PRD FR-03: integer cells 0–255, binary 0/1).

export const MIN_SIZE = 2;
export const MAX_SIZE = 10;

/** An H×W integer matrix with minSize ≤ H, W ≤ 10 and every value in [min, max]. */
export function matrixSchema(min: number, max: number, minSize = MIN_SIZE): z.ZodType<Grid> {
  const row = z
    .array(
      z
        .number()
        .int({ error: 'Nilai harus bilangan bulat' })
        .min(min, { error: `Nilai minimal ${min}` })
        .max(max, { error: `Nilai maksimal ${max}` }),
    )
    .min(minSize, { error: `Lebar minimal ${minSize}` })
    .max(MAX_SIZE, { error: `Lebar maksimal ${MAX_SIZE}` });
  return z
    .array(row)
    .min(minSize, { error: `Tinggi minimal ${minSize}` })
    .max(MAX_SIZE, { error: `Tinggi maksimal ${MAX_SIZE}` })
    .refine((rows) => rows.every((r) => r.length === rows[0]?.length), {
      error: 'Semua baris harus sama panjang',
    });
}

/** Grayscale uint8 image. */
export const imageSchema = matrixSchema(0, 255);
/** Binary image (0/1). */
export const binaryImageSchema = matrixSchema(0, 1);

export const shapeOf = (img: Grid): [height: number, width: number] => [
  img.length,
  img[0]?.length ?? 0,
];

/** Value at (y, x); the configs guarantee rectangular grids, so it is always defined. */
export const at = (img: Grid, y: number, x: number): number => img[y]?.[x] ?? 0;

/** The example image of the S1 lessons (TASKS.md T5.2: manual verification input). */
export const EXAMPLE_IMAGE: Grid = [
  [12, 200, 45],
  [130, 90, 255],
  [0, 127, 128],
];

/**
 * f(y, x) with the border rule of a padding mode, read straight from the image (no pad()):
 * zero → 0 outside, replicate → nearest edge pixel. Reference implementations use it.
 */
export function sample(img: Grid, y: number, x: number, mode: 'zero' | 'replicate'): number {
  const [height, width] = shapeOf(img);
  const inside = y >= 0 && y < height && x >= 0 && x < width;
  if (!inside && mode === 'zero') return 0;
  return at(img, Math.min(Math.max(y, 0), height - 1), Math.min(Math.max(x, 0), width - 1));
}

export const paddingModeSchema = z.enum(['zero', 'replicate']);
