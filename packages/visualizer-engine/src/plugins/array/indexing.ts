import { z } from 'zod';

import { cellsOf } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { GridSnapshot } from '../../protocol.js';
import { at, EXAMPLE_IMAGE, imageSchema, MAX_SIZE, shapeOf } from '../config.js';

const configSchema = z
  .strictObject({
    image: imageSchema,
    y: z
      .number()
      .int()
      .min(0)
      .max(MAX_SIZE - 1),
    x: z
      .number()
      .int()
      .min(0)
      .max(MAX_SIZE - 1),
  })
  .refine(({ image, y }) => y < image.length, { error: 'y di luar tinggi citra', path: ['y'] })
  .refine(({ image, x }) => x < (image[0]?.length ?? 0), {
    error: 'x di luar lebar citra',
    path: ['x'],
  });

type Config = z.infer<typeof configSchema>;

/** Lesson S1-1: shape and `img[y, x]` = row y, column x. 4 frames. */
export const arrayIndexing = definePlugin<Config>({
  type: 'array.indexing',
  title: 'Indexing array 2D',
  version: 1,
  configSchema,
  defaultConfig: { image: EXAMPLE_IMAGE, y: 1, x: 2 },
  pseudocode: ['H, W = img.shape', 'baris = img[y, :]', 'kolom = img[:, x]', 'nilai = img[y, x]'],
  reference: ({ image, y, x }) => [[at(image, y, x)]],
  *run({ image, y, x }) {
    const [height, width] = shapeOf(image);
    const img = (cells?: GridSnapshot['cells']): GridSnapshot => ({
      id: 'img',
      label: `img (${height}×${width})`,
      data: image,
      dtype: 'uint8',
      ...(cells ? { cells } : {}),
    });
    const value = at(image, y, x);

    yield {
      index: 0,
      line: 1,
      narration: `Citra punya ${height} baris dan ${width} kolom, jadi shape = (${height}, ${width}).`,
      vars: { H: String(height), W: String(width), y: String(y), x: String(x) },
      grids: [img()],
    };
    yield {
      index: 1,
      line: 2,
      narration: `Indeks pertama memilih baris: y = ${y} adalah baris ke-${y} dari atas (mulai 0).`,
      vars: { H: String(height), W: String(width), y: String(y), x: String(x) },
      grids: [img(cellsOf('window', y, 0, 1, width))],
    };
    yield {
      index: 2,
      line: 3,
      narration: `Indeks kedua memilih kolom: x = ${x} adalah kolom ke-${x} dari kiri.`,
      vars: { H: String(height), W: String(width), y: String(y), x: String(x) },
      grids: [img(cellsOf('window', 0, x, height, 1))],
    };
    yield {
      index: 3,
      line: 4,
      narration: `Perpotongan baris ${y} dan kolom ${x} adalah img[${y}, ${x}] = ${value}.`,
      vars: {
        H: String(height),
        W: String(width),
        y: String(y),
        x: String(x),
        nilai: String(value),
      },
      grids: [
        img(cellsOf('current', y, x)),
        { id: 'nilai', data: [[value]], dtype: 'uint8', cells: cellsOf('written', 0, 0) },
      ],
    };
  },
});
