import { z } from 'zod';

import { cellsOf, type Grid, pad } from '../../helpers/grid.js';
import type { Frame, GridSnapshot } from '../../protocol.js';
import { imageSchema, paddingModeSchema, sample, shapeOf } from '../config.js';
import { EDGE_IMAGE, KERNEL_PRESETS, kernelSchema, tidy, toOutput } from './kernel.js';

// Shared by conv.correlation and conv.convolution: the same sliding weighted sum, the
// convolution just slides the kernel rotated by 180°.

export const linearConfigSchema = z.strictObject({
  image: imageSchema,
  kernel: kernelSchema,
  padding: paddingModeSchema,
  /** Round and limit the output to 0–255 (uint8); off by default (TASKS.md T5.3). */
  clip: z.boolean(),
});

export type LinearConfig = z.infer<typeof linearConfigSchema>;

export const LINEAR_DEFAULT: LinearConfig = {
  image: EDGE_IMAGE,
  kernel: KERNEL_PRESETS.sobel_x,
  padding: 'zero',
  clip: false,
};

/**
 * Reference from the definition, without pad(): correlation sums w(i, j)·f(y + i, x + j);
 * convolution sums w(i, j)·f(y − i, x − j), written here with mirrored kernel indices.
 */
export function referenceLinear(
  { image, kernel, padding, clip }: LinearConfig,
  convolve: boolean,
): Grid {
  const [height, width] = shapeOf(image);
  const k = kernel.length;
  const p = Math.floor(k / 2);
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      let sum = 0;
      for (let i = 0; i < k; i += 1) {
        for (let j = 0; j < k; j += 1) {
          const w = convolve ? kernel[k - 1 - i]?.[k - 1 - j] : kernel[i]?.[j];
          sum += (w ?? 0) * sample(image, y + i - p, x + j - p, padding);
        }
      }
      return toOutput(sum, clip);
    }),
  );
}

interface SlideOptions {
  config: LinearConfig;
  /** The kernel actually slid: w (correlation) or w_rot (convolution). */
  weights: Grid;
  weightsId: string;
  /** Pseudocode line of `out[y, x] = ...`. */
  line: number;
  /** Index of the first yielded frame. */
  start: number;
}

/**
 * One frame per output pixel: window on pad, element products, their sum written to out.
 * Returns the raw (unrounded) sums for the closing frame.
 */
export function* slide({
  config,
  weights,
  weightsId,
  line,
  start,
}: SlideOptions): Generator<Frame, Grid> {
  const { image, padding } = config;
  const [height, width] = shapeOf(image);
  const k = weights.length;
  const padded = pad(image, Math.floor(k / 2), padding);
  const out: (number | null)[][] = Array.from({ length: height }, () =>
    new Array<null>(width).fill(null),
  );
  const sums: Grid = Array.from({ length: height }, () => new Array<number>(width).fill(0));
  const kernelGrid: GridSnapshot = { id: weightsId, data: weights, dtype: 'float64' };
  let n = start;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      const products = weights.map((row, i) =>
        row.map((w, j) => {
          const product = w * (padded[y + i]?.[x + j] ?? 0);
          sum += product;
          return tidy(product);
        }),
      );
      const value = tidy(sum);
      const sumRow = sums[y];
      if (sumRow) sumRow[x] = sum;
      const outRow = out[y];
      if (outRow) outRow[x] = value;
      yield {
        index: n++,
        line,
        narration: `Jendela pad[${y}:${y + k}, ${x}:${x + k}] dikalikan elemen demi elemen dengan ${weightsId}, lalu semua hasilnya dijumlahkan: out[${y}, ${x}] = ${value}.`,
        vars: { y: String(y), x: String(x), jumlah: String(value) },
        grids: [
          {
            id: 'pad',
            data: padded,
            dtype: 'uint8',
            cells: [
              ...cellsOf('window', y, x, k, k),
              ...cellsOf('current', y + Math.floor(k / 2), x + Math.floor(k / 2)),
            ],
          },
          kernelGrid,
          { id: 'produk', label: `win × ${weightsId}`, data: products, dtype: 'float64' },
          {
            id: 'out',
            data: out.map((r) => [...r]),
            dtype: 'float64',
            cells: cellsOf('written', y, x),
          },
        ],
      };
    }
  }
  return sums;
}

/** The opening frame: padding added so the output keeps the input size. */
export function padFrame(config: LinearConfig, index: number, extra: string): Frame {
  const { image, kernel, padding } = config;
  const [height, width] = shapeOf(image);
  const p = Math.floor(kernel.length / 2);
  return {
    index,
    line: 1,
    narration: `Kernel ${kernel.length}×${kernel.length} butuh ${padding} padding p = ${p} agar output tetap ${height}×${width}. ${extra}`,
    vars: { p: String(p), padding, clip: String(config.clip) },
    grids: [
      { id: 'img', data: image, dtype: 'uint8' },
      {
        id: 'pad',
        data: pad(image, p, padding),
        dtype: 'uint8',
        cells: cellsOf('window', p, p, height, width),
      },
      { id: 'w', data: kernel, dtype: 'float64' },
    ],
  };
}

/** The closing frame: the full output, clipped to 0–255 when `clip` is on. */
export function outputFrame(
  config: LinearConfig,
  index: number,
  clipLine: number,
  sums: Grid,
): Frame {
  const result = sums.map((row) => row.map((sum) => toOutput(sum, config.clip)));
  return {
    index,
    line: config.clip ? clipLine : null,
    narration: config.clip
      ? 'Selesai. Karena clip aktif, nilai dibulatkan lalu dibatasi ke 0–255 (uint8).'
      : 'Selesai. Output tidak di-clip, jadi nilai negatif atau di atas 255 tetap terlihat.',
    vars: { clip: String(config.clip) },
    grids: [
      { id: 'img', data: config.image, dtype: 'uint8' },
      { id: 'out', data: result, dtype: config.clip ? 'uint8' : 'float64' },
    ],
  };
}
