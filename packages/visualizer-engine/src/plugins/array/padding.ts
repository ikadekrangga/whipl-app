import { z } from 'zod';

import { cellsOf, pad } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { EXAMPLE_IMAGE, imageSchema, shapeOf } from '../config.js';

const configSchema = z.strictObject({
  image: imageSchema,
  /** p: border width; a k×k window needs p = ⌊k/2⌋. */
  size: z.number().int().min(1).max(3),
  mode: z.enum(['zero', 'replicate']),
});

type Config = z.infer<typeof configSchema>;

const MODE_LABEL = { zero: 'zero padding', replicate: 'replicate padding' } as const;

/**
 * Lesson S1-2: np.pad with zero or replicate ("edge"). Fills `pad` one row per frame:
 * frames = (H + 2p) + 2.
 */
export const arrayPadding = definePlugin<Config>({
  type: 'array.padding',
  title: 'Padding',
  version: 1,
  configSchema,
  defaultConfig: { image: EXAMPLE_IMAGE, size: 1, mode: 'zero' },
  pseudocode: [
    'pad = np.zeros((H + 2*p, W + 2*p))',
    'for yp in range(H + 2*p):',
    '    for xp in range(W + 2*p):',
    '        y, x = yp - p, xp - p',
    '        pad[yp, xp] = img[y, x] jika di dalam, selain itu 0 / tepi terdekat',
  ],
  reference: ({ image, size, mode }) => pad(image, size, mode),
  *run({ image, size, mode }) {
    const [height, width] = shapeOf(image);
    const full = pad(image, size, mode);
    const rows = height + 2 * size;
    const cols = width + 2 * size;
    const filled: (number | null)[][] = Array.from({ length: rows }, () =>
      new Array<null>(cols).fill(null),
    );
    const label = `pad (${MODE_LABEL[mode]}, ${rows}×${cols})`;
    const vars = { p: String(size), mode, H: String(height), W: String(width) };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `Citra ${height}×${width} diberi bingkai p = ${size} di setiap sisi, jadi pad berukuran ${rows}×${cols}.`,
      vars,
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'pad', label, data: filled.map((r) => [...r]), dtype: 'uint8' },
      ],
    });
    for (let yp = 0; yp < rows; yp += 1) {
      filled[yp] = [...(full[yp] ?? [])];
      const y = yp - size;
      const inside = y >= 0 && y < height;
      yield frame({
        line: 5,
        narration: inside
          ? `Baris ${yp} pad: bagian tengah disalin dari baris ${y} img, tepi kiri-kanan ${mode === 'zero' ? 'diisi 0' : 'mengulang nilai tepi'}.`
          : `Baris ${yp} pad berada di luar citra: ${mode === 'zero' ? 'semua diisi 0' : `mengulang baris ${y < 0 ? 0 : height - 1} img`}.`,
        vars: { ...vars, yp: String(yp) },
        grids: [
          {
            id: 'img',
            data: image,
            dtype: 'uint8',
            ...(inside ? { cells: cellsOf('read', y, 0, 1, width) } : {}),
          },
          {
            id: 'pad',
            label,
            data: filled.map((r) => [...r]),
            dtype: 'uint8',
            cells: cellsOf('written', yp, 0, 1, cols),
          },
        ],
      });
    }
    yield frame({
      line: 1,
      narration: `Selesai: piksel asli ada di tengah (kotak window), bingkainya hasil ${MODE_LABEL[mode]}.`,
      vars,
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        {
          id: 'pad',
          label,
          data: full,
          dtype: 'uint8',
          cells: cellsOf('window', size, size, height, width),
        },
      ],
    });
  },
});
