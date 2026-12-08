import { z } from 'zod';

import { cellsOf, type Grid } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Cell, Frame } from '../../protocol.js';
import { at, imageSchema, shapeOf } from '../config.js';
import { connectivitySchema, formatQueue, neighbours } from './neighbours.js';

const configSchema = z
  .strictObject({
    image: imageSchema,
    seed: z.strictObject({ y: z.number().int().min(0).max(9), x: z.number().int().min(0).max(9) }),
    /** T in |f(q) − f(seed)| ≤ T. */
    tolerance: z.number().int().min(0).max(255),
    connectivity: connectivitySchema,
  })
  .refine(({ image, seed }) => seed.y < image.length && seed.x < (image[0]?.length ?? 0), {
    error: 'Seed di luar citra',
    path: ['seed'],
  });

type Config = z.infer<typeof configSchema>;

/**
 * Reference by fixpoint, independent of the BFS in run(): keep adding every similar pixel that
 * touches the region until nothing changes.
 */
function regionReference({ image, seed, tolerance, connectivity }: Config): Grid {
  const [height, width] = shapeOf(image);
  const base = at(image, seed.y, seed.x);
  const region: Grid = image.map((row, y) =>
    row.map((_, x) => (y === seed.y && x === seed.x ? 1 : 0)),
  );
  let changed = true;
  while (changed) {
    changed = false;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (region[y]?.[x] === 1 || Math.abs(at(image, y, x) - base) > tolerance) continue;
        if (
          neighbours(y, x, height, width, connectivity).some(([ny, nx]) => region[ny]?.[nx] === 1)
        ) {
          const row = region[y];
          if (row) row[x] = 1;
          changed = true;
        }
      }
    }
  }
  return region;
}

/** A dark-to-mid gradient region on the left and a bright object on the right. */
const GRADIENT_IMAGE: Grid = [
  [20, 25, 30, 200, 210],
  [22, 28, 35, 205, 215],
  [25, 30, 40, 90, 220],
  [30, 35, 45, 95, 225],
  [120, 125, 130, 210, 230],
];

/**
 * Lesson S4-3: region growing from a seed with |f(q) − f(seed)| ≤ T, by BFS. One frame per
 * dequeued pixel: frames = region size + 2.
 */
export const segRegionGrowing = definePlugin<Config>({
  type: 'seg.region_growing',
  title: 'Region growing',
  version: 1,
  configSchema,
  defaultConfig: { image: GRADIENT_IMAGE, seed: { y: 0, x: 0 }, tolerance: 25, connectivity: 4 },
  pseudocode: [
    'daerah = zeros; daerah[seed] = 1; antrean = [seed]',
    'while antrean:',
    '    p = antrean.pop(0)',
    '    for q in tetangga(p):',
    '        if daerah[q] == 0 and abs(img[q] - img[seed]) <= T:',
    '            daerah[q] = 1; antrean.append(q)',
  ],
  reference: regionReference,
  *run({ image, seed, tolerance, connectivity }) {
    const [height, width] = shapeOf(image);
    const base = at(image, seed.y, seed.x);
    const region: Grid = image.map((row) => row.map(() => 0));
    const mark = (y: number, x: number): void => {
      const row = region[y];
      if (row) row[x] = 1;
    };
    mark(seed.y, seed.x);
    const queue: [number, number][] = [[seed.y, seed.x]];
    const vars = { seed: `(${seed.y}, ${seed.x})`, 'f(seed)': String(base), T: String(tolerance) };
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `Daerah dimulai dari seed (${seed.y}, ${seed.x}) = ${base}. Tetangga-${connectivity} q ikut masuk jika |f(q) − ${base}| ≤ ${tolerance}, yaitu ${Math.max(0, base - tolerance)}–${Math.min(255, base + tolerance)}.`,
      vars: { ...vars, antrean: formatQueue(queue) },
      grids: [
        { id: 'img', data: image, dtype: 'uint8', cells: cellsOf('current', seed.y, seed.x) },
        {
          id: 'daerah',
          data: region.map((r) => [...r]),
          dtype: 'uint8',
          cells: cellsOf('written', seed.y, seed.x),
        },
      ],
    });
    while (queue.length > 0) {
      const [py, px] = queue.shift() ?? [seed.y, seed.x];
      const checks: Cell[] = [];
      const added: Cell[] = [];
      for (const [qy, qx] of neighbours(py, px, height, width, connectivity)) {
        if (region[qy]?.[qx] === 1) continue;
        const similar = Math.abs(at(image, qy, qx) - base) <= tolerance;
        checks.push(...cellsOf(similar ? 'match' : 'mismatch', qy, qx));
        if (similar) {
          mark(qy, qx);
          queue.push([qy, qx]);
          added.push(...cellsOf('written', qy, qx));
        }
      }
      const rejected = checks.length - added.length;
      yield frame({
        line: 5,
        narration:
          checks.length === 0
            ? `Ambil (${py}, ${px}): semua tetangganya sudah masuk daerah.`
            : `Ambil (${py}, ${px}): ${added.length} tetangga cukup mirip dan masuk daerah, ${rejected} ditolak karena selisihnya lebih dari ${tolerance}.`,
        vars: { ...vars, p: `(${py}, ${px})`, antrean: formatQueue(queue) },
        grids: [
          {
            id: 'img',
            data: image,
            dtype: 'uint8',
            cells: [...checks, ...cellsOf('current', py, px)],
          },
          { id: 'daerah', data: region.map((r) => [...r]), dtype: 'uint8', cells: added },
        ],
      });
    }
    const size = region.flat().filter((v) => v === 1).length;
    yield frame({
      line: null,
      narration: `Selesai: antrean kosong, daerah berisi ${size} piksel. Hasilnya bergantung pada seed dan T.`,
      vars: { ...vars, ukuran: String(size) },
      grids: [
        { id: 'img', data: image, dtype: 'uint8' },
        { id: 'daerah', data: region, dtype: 'uint8' },
      ],
    });
  },
});
