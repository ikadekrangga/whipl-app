import { z } from 'zod';

import { cellsOf, type Grid, pad, window } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { at, imageSchema, shapeOf } from '../config.js';
import { EDGE_IMAGE } from './kernel.js';

const configSchema = z
  .strictObject({
    image: imageSchema,
    /** Window size k (k×k). */
    size: z.union([z.literal(3), z.literal(5)]),
    /** "none": the window must fit inside the image, so the output shrinks. */
    padding: z.enum(['none', 'zero', 'replicate']),
  })
  .refine(
    ({ image, size, padding }) =>
      padding !== 'none' || (image.length >= size && (image[0]?.length ?? 0) >= size),
    { error: 'Tanpa padding, citra minimal sebesar jendela', path: ['image'] },
  );

type Config = z.infer<typeof configSchema>;

/**
 * Lesson S2-1: a k×k window slides over every position (stride 1, row-major); out[y, x] is the
 * value under the window centre. frames = H_out·W_out + 2.
 */
export const convSlidingWindow = definePlugin<Config>({
  type: 'conv.sliding_window',
  title: 'Sliding window',
  version: 1,
  configSchema,
  defaultConfig: { image: EDGE_IMAGE, size: 3, padding: 'zero' },
  pseudocode: [
    'pad = np.pad(img, p, mode)  # dilewati jika tanpa padding',
    'for y in range(H_out):',
    '    for x in range(W_out):',
    '        win = pad[y:y+k, x:x+k]',
    '        out[y, x] = win[p, p]  # pusat jendela',
  ],
  // Without padding the centres are the pixels at least p away from the border.
  reference: ({ image, size, padding }) => {
    const [height, width] = shapeOf(image);
    const p = Math.floor(size / 2);
    return padding === 'none'
      ? window(image, p, p, height - 2 * p, width - 2 * p)
      : image.map((row) => [...row]);
  },
  *run({ image, size, padding }) {
    const [height, width] = shapeOf(image);
    const p = Math.floor(size / 2);
    const source: Grid = padding === 'none' ? image : pad(image, p, padding);
    const sourceId = padding === 'none' ? 'img' : 'pad';
    const outH = source.length - size + 1;
    const outW = (source[0]?.length ?? 0) - size + 1;
    const out: (number | null)[][] = Array.from({ length: outH }, () =>
      new Array<null>(outW).fill(null),
    );
    const vars = { k: String(size), p: String(p), padding };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration:
        padding === 'none'
          ? `Tanpa padding, jendela ${size}×${size} hanya muat di ${outH}×${outW} posisi, jadi output menyusut dari ${height}×${width} menjadi ${outH}×${outW}.`
          : `Dengan ${padding} padding p = ${p}, jendela ${size}×${size} muat di setiap piksel, jadi output tetap ${height}×${width}.`,
      vars: { ...vars, H_out: String(outH), W_out: String(outW) },
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        ...(padding === 'none' ? [] : [{ id: 'pad', data: source, dtype: 'uint8' }]),
        { id: 'out', data: out.map((r) => [...r]), dtype: 'uint8' },
      ],
    });
    for (let y = 0; y < outH; y += 1) {
      for (let x = 0; x < outW; x += 1) {
        const centre = at(source, y + p, x + p);
        const row = out[y];
        if (row) row[x] = centre;
        yield frame({
          line: 5,
          narration: `Jendela ${sourceId}[${y}:${y + size}, ${x}:${x + size}]; pusatnya ${sourceId}[${y + p}, ${x + p}] = ${centre} menjadi out[${y}, ${x}].`,
          vars: { ...vars, y: String(y), x: String(x) },
          grids: [
            {
              id: sourceId,
              data: source,
              dtype: 'uint8',
              cells: [...cellsOf('window', y, x, size, size), ...cellsOf('current', y + p, x + p)],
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
      narration: `Selesai: jendela berhenti di ${outH * outW} posisi, satu untuk setiap piksel output.`,
      vars: { ...vars, H_out: String(outH), W_out: String(outW) },
      grids: [
        { id: sourceId, data: source, dtype: 'uint8' },
        { id: 'out', data: out.map((r) => [...r]), dtype: 'uint8' },
      ],
    });
  },
});
