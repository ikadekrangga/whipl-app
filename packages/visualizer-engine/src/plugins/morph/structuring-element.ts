import { z } from 'zod';

import { cellsOf, rotate180 } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Cell } from '../../protocol.js';
import { shapeOf } from '../config.js';
import { CONVENTION, morphImageSchema, SE_LABEL, seMatrix, seSchema } from './common.js';
import { BLOCK_IMAGE } from './images.js';

const configSchema = z
  .strictObject({
    image: morphImageSchema,
    se: seSchema,
    /** z = (y, x): where the SE origin is placed. */
    y: z.number().int().min(0).max(9),
    x: z.number().int().min(0).max(9),
  })
  .refine(({ image, y, x }) => y < image.length && x < (image[0]?.length ?? 0), {
    error: 'Posisi z di luar citra',
    path: ['y'],
  });

type Config = z.infer<typeof configSchema>;

/**
 * Lesson S3-1: binary image as a set, the SE and its origin, reflection B̂, and translation
 * (B)_z. The last frame's mask marks the pixels covered by (B)_z. 4 frames.
 */
export const morphStructuringElement = definePlugin<Config>({
  type: 'morph.structuring_element',
  title: 'Structuring element',
  version: 1,
  configSchema,
  defaultConfig: { image: BLOCK_IMAGE, se: { shape: 'cross', size: 3 }, y: 2, x: 2 },
  pseudocode: [
    'A = citra biner  # objek = 1',
    'B = SE; origin = (p, p)',
    'B_ref = np.rot90(B, 2)  # refleksi',
    '(B)_z: origin B diletakkan di z = (y, x)',
  ],
  // Independent of run(): a pixel is covered when its offset from z is an SE cell set to 1.
  reference: ({ image, se, y, x }) => {
    const b = seMatrix(se);
    const p = Math.floor(b.length / 2);
    return image.map((row, r) => row.map((_, c) => (b[r - y + p]?.[c - x + p] === 1 ? 1 : 0)));
  },
  *run({ image, se, y, x }) {
    const b = seMatrix(se);
    const k = b.length;
    const p = Math.floor(k / 2);
    const [height, width] = shapeOf(image);
    const reflected = rotate180(b);
    const symmetric = reflected.every((row, r) => row.every((v, c) => v === b[r]?.[c]));
    const label = `${SE_LABEL[se.shape]} ${k}×${k}`;

    yield {
      index: 0,
      line: 1,
      narration: `${CONVENTION} Citra biner dipandang sebagai himpunan A, yaitu koordinat piksel bernilai 1 (${image.flat().filter((v) => v === 1).length} piksel).`,
      vars: { H: String(height), W: String(width) },
      grids: [{ id: 'A', data: image, dtype: 'uint8' }],
    };
    yield {
      index: 1,
      line: 2,
      narration: `SE ${label}: sel bernilai 1 menentukan tetangga yang diperiksa, sel 0 diabaikan. Origin ada di tengah, (${p}, ${p}).`,
      vars: { SE: label, origin: `(${p}, ${p})` },
      grids: [{ id: 'B', data: b, dtype: 'uint8', cells: cellsOf('current', p, p) }],
    };
    yield {
      index: 2,
      line: 3,
      narration: symmetric
        ? 'Refleksi B̂ memutar SE 180° terhadap origin. SE ini simetris, jadi B̂ = B.'
        : 'Refleksi B̂ memutar SE 180° terhadap origin. SE ini tidak simetris, jadi B̂ berbeda dari B (sel merah).',
      vars: { simetris: symmetric ? 'ya' : 'tidak' },
      grids: [
        { id: 'B', data: b, dtype: 'uint8', cells: cellsOf('current', p, p) },
        {
          id: 'B_ref',
          data: reflected,
          dtype: 'uint8',
          cells: reflected.flatMap((row, r) =>
            row.flatMap((v, c) => cellsOf(v === b[r]?.[c] ? 'match' : 'mismatch', r, c)),
          ),
        },
      ],
    };
    const mask = image.map((row) => row.map(() => 0));
    const checks: Cell[] = [];
    b.forEach((row, i) => {
      row.forEach((v, j) => {
        const r = y + i - p;
        const c = x + j - p;
        if (v !== 1 || r < 0 || c < 0 || r >= height || c >= width) return;
        const maskRow = mask[r];
        if (maskRow) maskRow[c] = 1;
        checks.push(...cellsOf(image[r]?.[c] === 1 ? 'match' : 'mismatch', r, c));
      });
    });
    const inside = checks.filter((cell) => cell.state === 'match').length;
    yield {
      index: 3,
      line: 4,
      narration: `Translasi (B)_z meletakkan origin SE di z = (${y}, ${x}). Dari ${checks.length} sel yang tertutup di dalam citra, ${inside} menimpa objek (hijau) dan ${checks.length - inside} menimpa latar (merah).`,
      vars: { y: String(y), x: String(x) },
      grids: [
        { id: 'A', data: image, dtype: 'uint8', cells: [...checks, ...cellsOf('current', y, x)] },
        { id: 'translasi', label: '(B)_z', data: mask, dtype: 'uint8' },
      ],
    };
  },
});
