import { z } from 'zod';

import { cellsOf } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { at, EXAMPLE_IMAGE, imageSchema, shapeOf } from '../config.js';

const OPS = ['negative', 'threshold', 'binary_invert'] as const;
type Op = (typeof OPS)[number];

const configSchema = z
  .strictObject({
    image: imageSchema,
    op: z.enum(OPS),
    /** T for op = "threshold": out = 1 if r ≥ T else 0. */
    threshold: z.number().int().min(0).max(255),
  })
  .refine(({ op, image }) => op !== 'binary_invert' || image.every((r) => r.every((v) => v <= 1)), {
    error: 'binary_invert membutuhkan citra biner (0/1)',
    path: ['image'],
  });

type Config = z.infer<typeof configSchema>;

const apply = (op: Op, r: number, t: number): number => {
  switch (op) {
    case 'negative':
      return 255 - r;
    case 'threshold':
      return r >= t ? 1 : 0;
    case 'binary_invert':
      return 1 - r;
  }
};

const formula = (op: Op, t: number): string => {
  switch (op) {
    case 'negative':
      return '255 - r';
    case 'threshold':
      return `1 jika r ≥ ${t}, selain itu 0`;
    case 'binary_invert':
      return '1 - r';
  }
};

/** The formula with r substituted, e.g. "255 - 12" or "12 ≥ 128 ? 1 : 0". */
const expression = (op: Op, r: number, t: number): string => {
  switch (op) {
    case 'negative':
      return `255 - ${r}`;
    case 'threshold':
      return `(${r} ≥ ${t} ? 1 : 0)`;
    case 'binary_invert':
      return `1 - ${r}`;
  }
};

const OP_LABEL: Record<Op, string> = {
  negative: 'negatif',
  threshold: 'threshold',
  binary_invert: 'inversi biner',
};

/**
 * Lesson S1-4: per-pixel operation. Three frames per pixel (position, read, write):
 * frames = 3·H·W + 2.
 */
export const loopPointwise = definePlugin<Config>({
  type: 'loop.pointwise',
  title: 'Operasi titik (pointwise)',
  version: 1,
  configSchema,
  defaultConfig: { image: EXAMPLE_IMAGE, op: 'threshold', threshold: 128 },
  pseudocode: [
    'out = np.zeros_like(img)',
    'for y in range(H):',
    '    for x in range(W):',
    '        r = img[y, x]',
    '        out[y, x] = f(r)',
  ],
  reference: ({ image, op, threshold }) =>
    image.map((row) => row.map((r) => apply(op, r, threshold))),
  *run({ image, op, threshold }) {
    const [height, width] = shapeOf(image);
    const outType = op === 'negative' ? 'uint8' : 'bool';
    const out: (number | null)[][] = Array.from({ length: height }, () =>
      new Array<null>(width).fill(null),
    );
    const f = formula(op, threshold);
    const vars = { op, 'f(r)': f, ...(op === 'threshold' ? { T: String(threshold) } : {}) };
    const outGrid = (cells?: Frame['grids'][number]['cells']): Frame['grids'][number] => ({
      id: 'out',
      data: out.map((r) => [...r]),
      dtype: outType,
      ...(cells ? { cells } : {}),
    });
    let n = 0;
    const frame = (fr: Omit<Frame, 'index'>): Frame => ({ index: n++, ...fr });

    yield frame({
      line: 1,
      narration: `Operasi ${OP_LABEL[op]}: setiap piksel out dihitung hanya dari piksel img di posisi yang sama, f(r) = ${f}.`,
      vars,
      grids: [{ id: 'img', data: image, dtype: 'uint8' }, outGrid()],
    });
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const r = at(image, y, x);
        const v = apply(op, r, threshold);
        const pos = { ...vars, y: String(y), x: String(x) };
        yield frame({
          line: 3,
          narration: `Posisi (${y}, ${x}).`,
          vars: pos,
          grids: [
            { id: 'img', data: image, dtype: 'uint8', cells: cellsOf('current', y, x) },
            outGrid(cellsOf('current', y, x)),
          ],
        });
        yield frame({
          line: 4,
          narration: `Baca r = img[${y}, ${x}] = ${r}.`,
          vars: { ...pos, r: String(r) },
          grids: [
            { id: 'img', data: image, dtype: 'uint8', cells: cellsOf('read', y, x) },
            outGrid(cellsOf('current', y, x)),
          ],
        });
        const row = out[y];
        if (row) row[x] = v;
        yield frame({
          line: 5,
          narration: `Tulis out[${y}, ${x}] = ${expression(op, r, threshold)} = ${v}.`,
          vars: { ...pos, r: String(r), 'out[y, x]': String(v) },
          grids: [
            { id: 'img', data: image, dtype: 'uint8', cells: cellsOf('read', y, x) },
            outGrid(cellsOf('written', y, x)),
          ],
        });
      }
    }
    yield frame({
      line: null,
      narration: `Selesai: ${height * width} piksel diproses satu per satu dengan rumus yang sama.`,
      vars,
      grids: [{ id: 'img', data: image, dtype: 'uint8' }, outGrid()],
    });
  },
});
