import { z } from 'zod';

import { cellsOf, type Grid, pad, rotate180 } from '../../helpers/grid.js';
import type { Cell, Frame } from '../../protocol.js';
import { matrixSchema, shapeOf } from '../config.js';

// Shared by the Series S3 plugins (TASKS.md T5.4): binary images 3–10, a 3×3 or 5×5
// structuring element with its origin in the centre, padding 0.

/** Binary image (0/1), 3 ≤ H, W ≤ 10. */
export const morphImageSchema = matrixSchema(0, 1, 3);

const seCellsSchema = z
  .array(z.array(z.number().int().min(0).max(1)))
  .refine((rows) => [3, 5].includes(rows.length) && rows.every((r) => r.length === rows.length), {
    error: 'SE harus 3×3 atau 5×5',
  })
  .refine((rows) => rows.some((r) => r.includes(1)), { error: 'SE minimal punya satu sel 1' });

/** A preset (square = 8-neighbourhood, cross = 4-neighbourhood) or a custom 0/1 matrix. */
export const seSchema = z.union([
  z.strictObject({
    shape: z.enum(['square', 'cross']),
    size: z.union([z.literal(3), z.literal(5)]),
  }),
  z.strictObject({ shape: z.literal('custom'), cells: seCellsSchema }),
]);

export type SE = z.infer<typeof seSchema>;

export const SQUARE_3: SE = { shape: 'square', size: 3 };
export const CROSS_3: SE = { shape: 'cross', size: 3 };

/** The SE as a 0/1 matrix; the origin is at (p, p). */
export function seMatrix(se: SE): Grid {
  if (se.shape === 'custom') return se.cells;
  const p = Math.floor(se.size / 2);
  return Array.from({ length: se.size }, (_, i) =>
    Array.from({ length: se.size }, (_, j) =>
      se.shape === 'square' || i === p || j === p ? 1 : 0,
    ),
  );
}

export const SE_LABEL: Record<SE['shape'], string> = {
  square: 'kotak',
  cross: 'silang',
  custom: 'custom',
};

export const CONVENTION = 'Konvensi: objek = 1 (putih), latar = 0 (hitam).';

export const ones = (g: Grid): number => g.flat().filter((v) => v === 1).length;

export type MorphOp = 'erosion' | 'dilation';

interface ScanOptions {
  op: MorphOp;
  image: Grid;
  se: Grid;
  /** Pseudocode line of the per-pixel step. */
  line: number;
  start: number;
  phase?: string;
  /** Name of the scanned image, for labels ("A", "E", ...). */
  source: string;
  /** Id of the output grid. */
  output: string;
}

/**
 * One frame per pixel. Erosion checks B, dilation the reflected B̂; every SE cell under the
 * window is marked match (pixel 1) or mismatch (pixel 0). Returns the output image.
 */
export function* scan({
  op,
  image,
  se,
  line,
  start,
  phase,
  source,
  output,
}: ScanOptions): Generator<Frame, Grid> {
  const [height, width] = shapeOf(image);
  const k = se.length;
  const p = Math.floor(k / 2);
  const mask = op === 'dilation' ? rotate180(se) : se;
  const maskId = op === 'dilation' ? 'B_ref' : 'B';
  const padded = pad(image, p, 'zero');
  const result: Grid = Array.from({ length: height }, () => new Array<number>(width).fill(0));
  const out: (number | null)[][] = Array.from({ length: height }, () =>
    new Array<null>(width).fill(null),
  );
  let n = start;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const checks: Cell[] = [];
      let hits = 0;
      let total = 0;
      mask.forEach((row, i) => {
        row.forEach((m, j) => {
          if (m !== 1) return;
          total += 1;
          const hit = padded[y + i]?.[x + j] === 1;
          if (hit) hits += 1;
          checks.push(...cellsOf(hit ? 'match' : 'mismatch', y + i, x + j));
        });
      });
      const value = op === 'erosion' ? (hits === total ? 1 : 0) : hits > 0 ? 1 : 0;
      const resultRow = result[y];
      if (resultRow) resultRow[x] = value;
      const outRow = out[y];
      if (outRow) outRow[x] = value;
      const target = `${output}[${y}, ${x}]`;
      yield {
        index: n++,
        line,
        ...(phase === undefined ? {} : { phase }),
        narration:
          op === 'erosion'
            ? hits === total
              ? `Semua ${total} sel SE menimpa 1 → ${target} = 1.`
              : `${total - hits} dari ${total} sel SE menimpa 0 → ${target} = 0.`
            : hits > 0
              ? `${hits} dari ${total} sel SE refleksi menimpa 1 → ${target} = 1.`
              : `Tidak ada sel SE refleksi yang menimpa 1 → ${target} = 0.`,
        vars: { y: String(y), x: String(x), cocok: `${hits}/${total}` },
        grids: [
          {
            id: 'pad',
            label: `${source} (padding 0)`,
            data: padded,
            dtype: 'uint8',
            cells: [...cellsOf('window', y, x, k, k), ...checks],
          },
          { id: maskId, data: mask, dtype: 'uint8', cells: cellsOf('current', p, p) },
          {
            id: output,
            data: out.map((r) => [...r]),
            dtype: 'uint8',
            cells: cellsOf('written', y, x),
          },
        ],
      };
    }
  }
  return result;
}
