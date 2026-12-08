import { z } from 'zod';

import { cellsOf } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { at, EXAMPLE_IMAGE, imageSchema, shapeOf } from '../config.js';

const configSchema = z.strictObject({ image: imageSchema });

type Config = z.infer<typeof configSchema>;

/**
 * Lesson S1-3: nested loop, row-major order. `urutan[y][x]` records the visit number.
 * frames = H·W + 2.
 */
export const loopTraversal = definePlugin<Config>({
  type: 'loop.traversal',
  title: 'Traversal nested loop',
  version: 1,
  configSchema,
  defaultConfig: { image: EXAMPLE_IMAGE },
  pseudocode: [
    'k = 0',
    'for y in range(H):',
    '    for x in range(W):',
    '        urutan[y, x] = k',
    '        k += 1',
  ],
  reference: ({ image }) => {
    const [height, width] = shapeOf(image);
    return Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => y * width + x),
    );
  },
  *run({ image }) {
    const [height, width] = shapeOf(image);
    const order: (number | null)[][] = Array.from({ length: height }, () =>
      new Array<null>(width).fill(null),
    );
    const vars = { H: String(height), W: String(width) };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `Loop luar berjalan di ${height} baris, loop dalam di ${width} kolom: total ${height * width} kunjungan.`,
      vars: { ...vars, k: '0' },
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'urutan', data: order.map((r) => [...r]), dtype: 'int64' },
      ],
    });
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const k = y * width + x;
        const row = order[y];
        if (row) row[x] = k;
        yield frame({
          line: 4,
          narration:
            x === 0
              ? `Baris baru y = ${y}: loop dalam mulai lagi dari x = 0. Kunjungan ke-${k} ke img[${y}, ${x}] = ${at(image, y, x)}.`
              : `Kunjungan ke-${k}: img[${y}, ${x}] = ${at(image, y, x)}.`,
          vars: { ...vars, y: String(y), x: String(x), k: String(k) },
          grids: [
            { id: 'img', data: image, dtype: 'uint8', cells: cellsOf('current', y, x) },
            {
              id: 'urutan',
              data: order.map((r) => [...r]),
              dtype: 'int64',
              cells: cellsOf('written', y, x),
            },
          ],
        });
      }
    }
    yield frame({
      line: null,
      narration: `Selesai: setiap piksel dikunjungi tepat sekali, baris demi baris (row-major).`,
      vars: { ...vars, k: String(height * width) },
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'urutan', data: order.map((r) => [...r]), dtype: 'int64' },
      ],
    });
  },
});
