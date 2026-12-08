import { z } from 'zod';

import { cellsOf, window } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { EXAMPLE_IMAGE, imageSchema, MAX_SIZE } from '../config.js';

const index = z.number().int().min(0).max(MAX_SIZE);

const configSchema = z
  .strictObject({ image: imageSchema, y0: index, y1: index, x0: index, x1: index })
  .refine(({ image, y0, y1 }) => y0 < y1 && y1 <= image.length, {
    error: 'Harus 0 ≤ y0 < y1 ≤ tinggi citra',
    path: ['y1'],
  })
  .refine(({ image, x0, x1 }) => x0 < x1 && x1 <= (image[0]?.length ?? 0), {
    error: 'Harus 0 ≤ x0 < x1 ≤ lebar citra',
    path: ['x1'],
  });

type Config = z.infer<typeof configSchema>;

/**
 * Lesson S1-2: `win = img[y0:y1, x0:x1]` (end exclusive). One frame per copied row:
 * frames = (y1 - y0) + 2.
 */
export const arraySlicing = definePlugin<Config>({
  type: 'array.slicing',
  title: 'Slicing',
  version: 1,
  configSchema,
  defaultConfig: { image: EXAMPLE_IMAGE, y0: 0, y1: 2, x0: 1, x1: 3 },
  pseudocode: [
    'win = img[y0:y1, x0:x1]',
    'for i in range(y1 - y0):',
    '    win[i, :] = img[y0 + i, x0:x1]',
  ],
  reference: ({ image, y0, y1, x0, x1 }) => window(image, y0, x0, y1 - y0, x1 - x0),
  *run({ image, y0, y1, x0, x1 }) {
    const h = y1 - y0;
    const w = x1 - x0;
    const area = cellsOf('window', y0, x0, h, w);
    const win: (number | null)[][] = Array.from({ length: h }, () => new Array<null>(w).fill(null));
    const vars = { y0: String(y0), y1: String(y1), x0: String(x0), x1: String(x1) };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `img[${y0}:${y1}, ${x0}:${x1}] mengambil baris ${y0}–${y1 - 1} dan kolom ${x0}–${x1 - 1}; indeks akhir (${y1} dan ${x1}) tidak ikut, jadi ukurannya ${h}×${w}.`,
      vars,
      grids: [
        { id: 'img', data: image, dtype: 'uint8', cells: area },
        { id: 'win', label: `win (${h}×${w})`, data: win.map((r) => [...r]), dtype: 'uint8' },
      ],
    });
    for (let i = 0; i < h; i += 1) {
      win[i] = image[y0 + i]?.slice(x0, x1) ?? [];
      yield frame({
        line: 3,
        narration: `Baris ${y0 + i} dari img (kolom ${x0}–${x1 - 1}) menjadi baris ${i} di win.`,
        vars: { ...vars, i: String(i) },
        grids: [
          {
            id: 'img',
            data: image,
            dtype: 'uint8',
            cells: [...area, ...cellsOf('read', y0 + i, x0, 1, w)],
          },
          {
            id: 'win',
            label: `win (${h}×${w})`,
            data: win.map((r) => [...r]),
            dtype: 'uint8',
            cells: cellsOf('written', i, 0, 1, w),
          },
        ],
      });
    }
    yield frame({
      line: 1,
      narration: `win berisi ${h}×${w} piksel. Di NumPy ini view: mengubah win ikut mengubah img.`,
      vars,
      grids: [
        { id: 'img', data: image, dtype: 'uint8', cells: area },
        { id: 'win', label: `win (${h}×${w})`, data: win.map((r) => [...r]), dtype: 'uint8' },
      ],
    });
  },
});
