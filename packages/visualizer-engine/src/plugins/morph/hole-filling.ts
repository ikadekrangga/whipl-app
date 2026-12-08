import { z } from 'zod';

import { cellsOf, type Grid } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Frame } from '../../protocol.js';
import { CONVENTION, morphImageSchema, ones } from './common.js';
import { RING_IMAGE } from './images.js';
import { holeFillRef } from './reference.js';

const configSchema = z
  .strictObject({
    image: morphImageSchema,
    /** X₀: a background pixel inside the hole. */
    seed: z.strictObject({ y: z.number().int().min(0).max(9), x: z.number().int().min(0).max(9) }),
    /** Iteration limit, so a seed outside any hole cannot run forever. */
    maxIterations: z.number().int().min(1).max(100),
  })
  .refine(({ image, seed }) => image[seed.y]?.[seed.x] === 0, {
    error: 'Titik awal harus piksel latar (0) di dalam citra',
    path: ['seed'],
  });

type Config = z.infer<typeof configSchema>;

/** One step of X_k = (X_{k−1} ⊕ cross) ∩ Aᶜ (a 4-neighbour grow, blocked by the object). */
function grow(x: Grid, a: Grid): Grid {
  return x.map((row, r) =>
    row.map((v, c) => {
      if (a[r]?.[c] === 1) return 0;
      const touched =
        v === 1 ||
        x[r - 1]?.[c] === 1 ||
        x[r + 1]?.[c] === 1 ||
        row[c - 1] === 1 ||
        row[c + 1] === 1;
      return touched ? 1 : 0;
    }),
  );
}

const same = (a: Grid, b: Grid): boolean =>
  a.every((row, r) => row.every((v, c) => v === b[r]?.[c]));

/**
 * Lesson S3-5: hole filling by iterated conditional dilation with the 3×3 cross, from a seed
 * X₀. Stops when X no longer changes or after maxIterations. frames = iterations + 2.
 */
export const morphHoleFilling = definePlugin<Config>({
  type: 'morph.hole_filling',
  title: 'Hole filling',
  version: 1,
  configSchema,
  defaultConfig: { image: RING_IMAGE, seed: { y: 3, x: 3 }, maxIterations: 20 },
  pseudocode: [
    'X = np.zeros_like(A); X[y0, x0] = 1',
    'for k in range(1, maks_iterasi + 1):',
    '    X_baru = dilasi(X, silang) & (A == 0)',
    '    if (X_baru == X).all(): break',
    '    X = X_baru',
    'hasil = X | A',
  ],
  reference: ({ image, seed, maxIterations }) => holeFillRef(image, seed.y, seed.x, maxIterations),
  *run({ image, seed, maxIterations }) {
    let x: Grid = image.map((row) => row.map(() => 0));
    const seedRow = x[seed.y];
    if (seedRow) seedRow[seed.x] = 1;
    const vars = { maks_iterasi: String(maxIterations) };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `${CONVENTION} Hole filling dimulai dari X₀ = titik (${seed.y}, ${seed.x}) di dalam lubang, lalu X ditumbuhkan dengan dilasi SE silang yang dibatasi latar (A = 0).`,
      vars: { ...vars, k: '0' },
      grids: [
        { id: 'A', data: image, dtype: 'uint8' },
        { id: 'X', data: x, dtype: 'uint8', cells: cellsOf('current', seed.y, seed.x) },
      ],
    });
    let converged = false;
    let k = 0;
    while (k < maxIterations && !converged) {
      k += 1;
      const next = grow(x, image);
      converged = same(next, x);
      const added = next.flatMap((row, r) =>
        row.flatMap((v, c) => (v === 1 && x[r]?.[c] !== 1 ? cellsOf('written', r, c) : [])),
      );
      x = next;
      yield frame({
        line: converged ? 4 : 3,
        narration: converged
          ? `Iterasi ${k}: X tidak berubah lagi, jadi lubang sudah terisi penuh dan loop berhenti.`
          : `Iterasi ${k}: dilasi X lalu irisan dengan latar menambah ${added.length} piksel; objek A menahan pertumbuhan.`,
        vars: { ...vars, k: String(k) },
        grids: [
          { id: 'A', data: image, dtype: 'uint8' },
          { id: 'X', data: x, dtype: 'uint8', cells: added },
        ],
      });
    }
    const result = x.map((row, r) => row.map((v, c) => (v === 1 || image[r]?.[c] === 1 ? 1 : 0)));
    yield frame({
      line: 6,
      narration: converged
        ? `hasil = X ∪ A: objek beserta lubang yang sudah terisi (${ones(image)} → ${ones(result)} piksel).`
        : `Batas ${maxIterations} iterasi tercapai sebelum X berhenti berubah; hasil = X ∪ A mungkin belum terisi penuh.`,
      vars: { ...vars, k: String(k) },
      grids: [
        { id: 'A', data: image, dtype: 'uint8' },
        { id: 'hasil', data: result, dtype: 'uint8' },
      ],
    });
  },
});
