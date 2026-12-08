import type { Grid } from '../../helpers/grid.js';
import { shapeOf } from '../config.js';

// Reference implementations written from the set definitions, independently of scan():
// A = {z | A(z) = 1}, B = SE offsets b relative to the origin. They back plugin.reference().

type Offset = readonly [number, number];

const offsets = (se: Grid): Offset[] => {
  const p = Math.floor(se.length / 2);
  return se.flatMap((row, i) => row.flatMap((v, j) => (v === 1 ? [[i - p, j - p] as const] : [])));
};

const inA = (a: Grid, y: number, x: number): boolean => a[y]?.[x] === 1;

const build = (a: Grid, test: (y: number, x: number) => boolean): Grid => {
  const [height, width] = shapeOf(a);
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => (test(y, x) ? 1 : 0)),
  );
};

/** A ⊖ B = {z | (B)_z ⊆ A}; outside the image counts as background. */
export const erodeRef = (a: Grid, se: Grid): Grid =>
  build(a, (y, x) => offsets(se).every(([dy, dx]) => inA(a, y + dy, x + dx)));

/** A ⊕ B = {z | (B̂)_z ∩ A ≠ ∅} = {z | ∃ b ∈ B: z − b ∈ A}. */
export const dilateRef = (a: Grid, se: Grid): Grid =>
  build(a, (y, x) => offsets(se).some(([dy, dx]) => inA(a, y - dy, x - dx)));

/** β(A) = A − (A ⊖ B). */
export const boundaryRef = (a: Grid, se: Grid): Grid => {
  const e = erodeRef(a, se);
  return build(a, (y, x) => inA(a, y, x) && !inA(e, y, x));
};

/**
 * Geodesic distance from the seed through the background (4-connected), by BFS. The
 * conditional dilation X_k = (X_{k−1} ⊕ cross) ∩ Aᶜ reaches exactly the pixels at distance ≤ k.
 */
export function backgroundDistances(a: Grid, seedY: number, seedX: number): Map<string, number> {
  const [height, width] = shapeOf(a);
  const dist = new Map<string, number>([[`${seedY},${seedX}`, 0]]);
  const queue: [number, number][] = [[seedY, seedX]];
  for (let head = 0; head < queue.length; head += 1) {
    const [y, x] = queue[head] ?? [0, 0];
    const d = dist.get(`${y},${x}`) ?? 0;
    for (const [dy, dx] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const ny = y + dy;
      const nx = x + dx;
      const key = `${ny},${nx}`;
      if (ny < 0 || nx < 0 || ny >= height || nx >= width || inA(a, ny, nx) || dist.has(key))
        continue;
      dist.set(key, d + 1);
      queue.push([ny, nx]);
    }
  }
  return dist;
}

/** X ∪ A where X = background pixels within `iterations` steps of the seed. */
export function holeFillRef(a: Grid, seedY: number, seedX: number, iterations: number): Grid {
  const dist = backgroundDistances(a, seedY, seedX);
  return build(a, (y, x) => inA(a, y, x) || (dist.get(`${y},${x}`) ?? Infinity) <= iterations);
}
