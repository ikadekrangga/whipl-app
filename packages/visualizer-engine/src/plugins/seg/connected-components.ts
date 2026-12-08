import { z } from 'zod';

import { cellsOf, type Grid } from '../../helpers/grid.js';
import { definePlugin } from '../../plugin.js';
import type { Cell, Frame } from '../../protocol.js';
import { binaryImageSchema, shapeOf } from '../config.js';
import { connectivitySchema, formatQueue, neighbours } from './neighbours.js';

const configSchema = z.strictObject({ image: binaryImageSchema, connectivity: connectivitySchema });

type Config = z.infer<typeof configSchema>;

/**
 * Reference with union-find, independent of the BFS in run(): merge every pair of neighbouring
 * foreground pixels, then number the sets in row-major order of their first pixel.
 */
export function labelsReference({ image, connectivity }: Config): Grid {
  const [height, width] = shapeOf(image);
  const parent = Array.from({ length: height * width }, (_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root] ?? root;
    return root;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (image[y]?.[x] !== 1) continue;
      for (const [ny, nx] of neighbours(y, x, height, width, connectivity)) {
        if (image[ny]?.[nx] === 1) parent[find(ny * width + nx)] = find(y * width + x);
      }
    }
  }
  const labelOf = new Map<number, number>();
  return image.map((row, y) =>
    row.map((v, x) => {
      if (v !== 1) return 0;
      const root = find(y * width + x);
      if (!labelOf.has(root)) labelOf.set(root, labelOf.size + 1);
      return labelOf.get(root) ?? 0;
    }),
  );
}

/** A stroke touching the top-left block only diagonally: 5 components with 4-, 4 with 8-connectivity. */
const BLOBS_IMAGE: Grid = [
  [1, 1, 0, 0, 0, 0],
  [1, 1, 0, 0, 1, 1],
  [0, 0, 1, 0, 1, 1],
  [0, 0, 1, 0, 0, 0],
  [1, 0, 0, 0, 0, 1],
  [1, 1, 0, 0, 1, 1],
];

/**
 * Lesson S4-2: BFS labeling. One frame per new label and per dequeued pixel:
 * frames = components + foreground pixels + 2.
 */
export const segConnectedComponents = definePlugin<Config>({
  type: 'seg.connected_components',
  title: 'Connected components',
  version: 1,
  configSchema,
  defaultConfig: { image: BLOBS_IMAGE, connectivity: 4 },
  pseudocode: [
    'label = 0; L = np.zeros_like(A)',
    'for y, x in urutan row-major:',
    '    if A[y, x] == 1 and L[y, x] == 0:',
    '        label += 1; L[y, x] = label; antrean = [(y, x)]',
    '        while antrean:',
    '            p = antrean.pop(0)',
    '            for q in tetangga(p):  # tetangga-4 atau tetangga-8',
    '                if A[q] == 1 and L[q] == 0: L[q] = label; antrean.append(q)',
  ],
  reference: labelsReference,
  *run({ image, connectivity }) {
    const [height, width] = shapeOf(image);
    const labels: Grid = image.map((row) => row.map(() => 0));
    const setLabel = (y: number, x: number, value: number): void => {
      const row = labels[y];
      if (row) row[x] = value;
    };
    const snapshot = (cells: Cell[]) => ({
      id: 'L',
      label: 'L (label)',
      data: labels.map((r) => [...r]),
      dtype: 'int64',
      cells,
    });
    let label = 0;
    let n = 0;
    const frame = (f: Omit<Frame, 'index'>): Frame => ({ index: n++, ...f });

    yield frame({
      line: 1,
      narration: `Setiap kelompok piksel 1 yang terhubung (tetangga-${connectivity}) akan diberi nomor label. L = 0 berarti latar atau belum berlabel.`,
      vars: { label: '0', antrean: '[]' },
      grids: [{ id: 'A', data: image, dtype: 'uint8' }, snapshot([])],
    });
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (image[y]?.[x] !== 1 || labels[y]?.[x] !== 0) continue;
        label += 1;
        setLabel(y, x, label);
        const queue: [number, number][] = [[y, x]];
        yield frame({
          line: 4,
          narration: `Piksel (${y}, ${x}) bernilai 1 dan belum berlabel → label baru ${label}, masuk antrean.`,
          vars: { label: String(label), antrean: formatQueue(queue) },
          grids: [
            { id: 'A', data: image, dtype: 'uint8', cells: cellsOf('current', y, x) },
            snapshot(cellsOf('written', y, x)),
          ],
        });
        while (queue.length > 0) {
          const [py, px] = queue.shift() ?? [y, x];
          const added: Cell[] = [];
          const checked: Cell[] = [];
          for (const [qy, qx] of neighbours(py, px, height, width, connectivity)) {
            checked.push(...cellsOf('read', qy, qx));
            if (image[qy]?.[qx] === 1 && labels[qy]?.[qx] === 0) {
              setLabel(qy, qx, label);
              queue.push([qy, qx]);
              added.push(...cellsOf('written', qy, qx));
            }
          }
          yield frame({
            line: 8,
            narration:
              added.length > 0
                ? `Ambil (${py}, ${px}) dari antrean: ${added.length} tetangga bernilai 1 yang belum berlabel diberi label ${label} dan masuk antrean.`
                : `Ambil (${py}, ${px}) dari antrean: tidak ada tetangga baru.`,
            vars: { label: String(label), p: `(${py}, ${px})`, antrean: formatQueue(queue) },
            grids: [
              {
                id: 'A',
                data: image,
                dtype: 'uint8',
                cells: [...checked, ...cellsOf('current', py, px)],
              },
              snapshot(added),
            ],
          });
        }
      }
    }
    yield frame({
      line: null,
      narration: `Selesai: ${label} komponen dengan tetangga-${connectivity}. Label terakhir sama dengan jumlah objek.`,
      vars: { label: String(label), komponen: String(label) },
      grids: [{ id: 'A', data: image, dtype: 'uint8' }, snapshot([])],
    });
  },
});
