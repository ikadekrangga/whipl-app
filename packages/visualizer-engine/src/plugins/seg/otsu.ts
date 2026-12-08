import { z } from 'zod';

import { cellsOf, type Grid } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Cell, Frame } from '../../protocol.js';
import { matrixSchema } from '../config.js';
import { tidy } from '../conv/kernel.js';

const configSchema = z
  .strictObject({
    image: matrixSchema(0, 255),
    /** Grey levels L: values are 0..L−1 and the histogram has L bins (one grid row). */
    levels: z.union([z.literal(8), z.literal(16), z.literal(256)]),
  })
  .refine(({ image, levels }) => image.every((row) => row.every((v) => v < levels)), {
    error: 'Nilai piksel harus kurang dari jumlah level',
    path: ['image'],
  });

type Config = z.infer<typeof configSchema>;

export function histogram(image: Grid, levels: number): number[] {
  const h = new Array<number>(levels).fill(0);
  for (const v of image.flat()) h[v] = (h[v] ?? 0) + 1;
  return h;
}

interface Split {
  /** Pixel count and intensity sum of class 0 (f ≤ T) and class 1 (f > T). */
  n0: number;
  n1: number;
  s0: number;
  s1: number;
}

const splitAt = (hist: number[], t: number): Split => {
  let n0 = 0;
  let n1 = 0;
  let s0 = 0;
  let s1 = 0;
  hist.forEach((count, i) => {
    if (i <= t) {
      n0 += count;
      s0 += i * count;
    } else {
      n1 += count;
      s1 += i * count;
    }
  });
  return { n0, n1, s0, s1 };
};

/**
 * σ²_B(T) = ω0·ω1·(μ0 − μ1)² = (n1·s0 − n0·s1)² / (N²·n0·n1), as an exact fraction so that
 * equal variances compare equal (tie-break: the smallest T wins). 0 when a class is empty.
 */
const between = ({ n0, n1, s0, s1 }: Split): { num: bigint; den: bigint } => {
  if (n0 === 0 || n1 === 0) return { num: 0n, den: 1n };
  const d = BigInt(n1 * s0 - n0 * s1);
  const total = BigInt(n0 + n1);
  return { num: d * d, den: total * total * BigInt(n0) * BigInt(n1) };
};

const greater = (a: { num: bigint; den: bigint }, b: { num: bigint; den: bigint }): boolean =>
  a.num * b.den > b.num * a.den;

const binarize = (image: Grid, t: number): Grid =>
  image.map((row) => row.map((v) => (v > t ? 1 : 0)));

/**
 * Reference, independent of run(): Otsu ⇔ minimum within-class variance. N·σ²_W = Σf² −
 * s0²/n0 − s1²/n1, so the best T maximises (s0²·n1 + s1²·n0)/(n0·n1); compared exactly.
 */
export function otsuReference(image: Grid, levels: number): number {
  const values = image.flat();
  let best = 0;
  let bestNum = -1n;
  let bestDen = 1n;
  for (let t = 0; t < levels - 1; t += 1) {
    const c0 = values.filter((v) => v <= t);
    const c1 = values.filter((v) => v > t);
    if (c0.length === 0 || c1.length === 0) continue;
    const s0 = BigInt(c0.reduce((a, b) => a + b, 0));
    const s1 = BigInt(c1.reduce((a, b) => a + b, 0));
    const n0 = BigInt(c0.length);
    const n1 = BigInt(c1.length);
    const num = s0 * s0 * n1 + s1 * s1 * n0;
    const den = n0 * n1;
    if (num * bestDen > bestNum * den) {
      best = t;
      bestNum = num;
      bestDen = den;
    }
  }
  return best;
}

/** A 5×5 image with a dark (1–2) and a bright (5–6) mode, for L = 8. */
const BIMODAL_IMAGE: Grid = [
  [1, 1, 2, 6, 6],
  [1, 2, 2, 5, 6],
  [2, 1, 1, 5, 5],
  [1, 2, 6, 6, 5],
  [2, 1, 5, 6, 6],
];

/**
 * Lesson S4-1: Otsu tries every T and keeps the one with the largest between-class variance.
 * One frame per candidate T = 0..L−2: frames = L + 1.
 */
export const segOtsu = definePlugin<Config>({
  type: 'seg.otsu',
  title: 'Threshold Otsu',
  version: 1,
  configSchema,
  defaultConfig: { image: BIMODAL_IMAGE, levels: 8 },
  pseudocode: [
    'hist = np.bincount(img.ravel(), minlength=L)',
    'for T in range(L - 1):',
    '    w0, w1 = proporsi kelas 0 (f <= T) dan kelas 1 (f > T)',
    '    m0, m1 = rata-rata intensitas kelas 0 dan kelas 1',
    '    var_b = w0 * w1 * (m0 - m1) ** 2',
    '    if var_b > var_maks: T_opt, var_maks = T, var_b',
    'out = (img > T_opt).astype(np.uint8)',
  ],
  reference: ({ image, levels }) => binarize(image, otsuReference(image, levels)),
  *run({ image, levels }) {
    const hist = histogram(image, levels);
    const total = image.flat().length;
    let bestT = 0;
    let best = { num: -1n, den: 1n };
    let bestText = '0';
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `Histogram menghitung jumlah piksel untuk setiap level 0–${levels - 1} (${total} piksel). Otsu hanya butuh histogram ini.`,
      vars: { L: String(levels), N: String(total) },
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'hist', label: 'histogram', data: [hist], dtype: 'int64' },
      ],
    });
    for (let t = 0; t < levels - 1; t += 1) {
      const split = splitAt(hist, t);
      const variance = between(split);
      const value = tidy(Number(variance.num) / Number(variance.den));
      const improved = greater(variance, best);
      if (improved) {
        bestT = t;
        best = variance;
        bestText = String(value);
      }
      const { n0, n1, s0, s1 } = split;
      const empty = n0 === 0 || n1 === 0;
      const cells: Cell[] = [
        ...hist.flatMap((_, i) => (i <= t ? cellsOf('window', 0, i) : [])),
        ...cellsOf('current', 0, t),
      ];
      yield frame({
        line: improved ? 6 : 5,
        narration: empty
          ? `T = ${t}: salah satu kelas kosong, jadi σ²_B = 0.`
          : improved
            ? `T = ${t}: σ²_B = ${value}, lebih besar dari sebelumnya, jadi T_opt = ${t}.`
            : `T = ${t}: σ²_B = ${value}, tidak lebih besar dari maksimum ${bestText} (T_opt tetap ${bestT}; jika sama, T terkecil dipertahankan).`,
        vars: {
          T: String(t),
          w0: String(tidy(n0 / total)),
          w1: String(tidy(n1 / total)),
          m0: n0 === 0 ? '-' : String(tidy(s0 / n0)),
          m1: n1 === 0 ? '-' : String(tidy(s1 / n1)),
          var_b: String(value),
          T_opt: String(bestT),
          var_maks: bestText,
        },
        grids: [
          {
            id: 'hist',
            label: 'histogram (kelas 0 ditandai)',
            data: [hist],
            dtype: 'int64',
            cells,
          },
        ],
      });
    }
    yield frame({
      line: 7,
      narration: `T optimal = ${bestT} (σ²_B maksimum ${bestText}; bila ada nilai sama, dipilih T terkecil). Piksel dengan f > ${bestT} menjadi 1.`,
      vars: { T_opt: String(bestT), var_maks: bestText },
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        {
          id: 'hist',
          label: 'histogram',
          data: [hist],
          dtype: 'int64',
          cells: cellsOf('match', 0, bestT),
        },
        { id: 'out', data: binarize(image, bestT), dtype: 'uint8' },
      ],
    });
  },
});
