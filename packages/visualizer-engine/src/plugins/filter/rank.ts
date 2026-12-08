import { z } from 'zod';

import { cellsOf, type Grid, pad } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { imageSchema, paddingModeSchema, sample, shapeOf } from '../config.js';

const OPS = ['median', 'min', 'max'] as const;
type Op = (typeof OPS)[number];

const configSchema = z.strictObject({
  image: imageSchema,
  size: z.union([z.literal(3), z.literal(5)]),
  padding: paddingModeSchema,
  op: z.enum(OPS),
});

type Config = z.infer<typeof configSchema>;

/** Index chosen in the sorted window of n values. */
const pick = (op: Op, n: number): number => {
  switch (op) {
    case 'median':
      return Math.floor(n / 2);
    case 'min':
      return 0;
    case 'max':
      return n - 1;
  }
};

const PICK_TEXT: Record<Op, string> = {
  median: 'nilai tengah',
  min: 'nilai terkecil',
  max: 'nilai terbesar',
};

const ascending = (a: number, b: number): number => a - b;

/** 5×5 image with salt-and-pepper noise (0 and 255) on a flat 10 background. */
const NOISY_IMAGE: Grid = [
  [10, 10, 10, 10, 10],
  [10, 255, 10, 10, 10],
  [10, 10, 10, 0, 10],
  [10, 10, 10, 10, 255],
  [0, 10, 10, 10, 10],
];

/**
 * Lesson S2-4: order-statistic filter. The window is sorted and one value picked (median,
 * min, max). frames = H·W + 2.
 */
export const filterRank = definePlugin<Config>({
  type: 'filter.rank',
  title: 'Filter rank (median, min, max)',
  version: 1,
  configSchema,
  defaultConfig: { image: NOISY_IMAGE, size: 3, padding: 'replicate', op: 'median' },
  pseudocode: [
    'pad = np.pad(img, p, mode)',
    'for y in range(H):',
    '    for x in range(W):',
    '        urut = np.sort(pad[y:y+k, x:x+k], axis=None)',
    '        out[y, x] = urut[i]  # median: k*k // 2, min: 0, max: -1',
  ],
  reference: ({ image, size, padding, op }) => {
    const p = Math.floor(size / 2);
    return image.map((row, y) =>
      row.map((_, x) => {
        const values: number[] = [];
        for (let i = -p; i <= p; i += 1) {
          for (let j = -p; j <= p; j += 1) values.push(sample(image, y + i, x + j, padding));
        }
        return values.sort(ascending)[pick(op, values.length)] ?? 0;
      }),
    );
  },
  *run({ image, size, padding, op }) {
    const [height, width] = shapeOf(image);
    const p = Math.floor(size / 2);
    const padded = pad(image, p, padding);
    const chosen = pick(op, size * size);
    const out: (number | null)[][] = Array.from({ length: height }, () =>
      new Array<null>(width).fill(null),
    );
    const vars = { op, k: String(size), i: String(chosen) };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `Filter ${op}: setiap jendela ${size}×${size} diurutkan, lalu diambil ${PICK_TEXT[op]} (indeks ${chosen} dari ${size * size}). Tidak ada perkalian dengan kernel.`,
      vars,
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'pad', data: padded, dtype: 'uint8', cells: cellsOf('window', p, p, height, width) },
      ],
    });
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const sorted = padded
          .slice(y, y + size)
          .flatMap((row) => row.slice(x, x + size))
          .sort(ascending);
        const value = sorted[chosen] ?? 0;
        const row = out[y];
        if (row) row[x] = value;
        yield frame({
          line: 5,
          narration: `Jendela di (${y}, ${x}) diurutkan; ${PICK_TEXT[op]} adalah ${value}, jadi out[${y}, ${x}] = ${value}.`,
          vars: { ...vars, y: String(y), x: String(x), hasil: String(value) },
          grids: [
            {
              id: 'pad',
              data: padded,
              dtype: 'uint8',
              cells: [...cellsOf('window', y, x, size, size), ...cellsOf('current', y + p, x + p)],
            },
            {
              id: 'urut',
              label: 'jendela terurut',
              data: [sorted],
              dtype: 'uint8',
              cells: cellsOf('match', 0, chosen),
            },
            {
              id: 'out',
              data: out.map((r) => [...r]),
              dtype: 'uint8',
              cells: cellsOf('written', y, x),
            },
          ],
        });
      }
    }
    yield frame({
      line: null,
      narration:
        op === 'median'
          ? 'Selesai: nilai ekstrem (0 dan 255) berada di ujung urutan sehingga tidak terpilih; noise hilang.'
          : `Selesai: filter ${op} memperluas daerah ${op === 'min' ? 'gelap' : 'terang'}.`,
      vars,
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'out', data: out.map((r) => [...r]), dtype: 'uint8' },
      ],
    });
  },
});
