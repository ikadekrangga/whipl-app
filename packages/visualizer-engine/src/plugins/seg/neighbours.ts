import { z } from 'zod';

/** 4- or 8-connectivity (S4 lessons). */
export const connectivitySchema = z.union([z.literal(4), z.literal(8)]);
export type Connectivity = z.infer<typeof connectivitySchema>;

const N4 = [
  [-1, 0],
  [0, -1],
  [0, 1],
  [1, 0],
] as const;
const N8 = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
] as const;

/** Neighbours of (y, x) inside an h×w grid, in a fixed order (top to bottom, left to right). */
export function neighbours(
  y: number,
  x: number,
  h: number,
  w: number,
  connectivity: Connectivity,
): [number, number][] {
  return (connectivity === 4 ? N4 : N8)
    .map(([dy, dx]): [number, number] => [y + dy, x + dx])
    .filter(([ny, nx]) => ny >= 0 && nx >= 0 && ny < h && nx < w);
}

/** "[(0, 1), (2, 3)]" for the queue shown in vars. */
export const formatQueue = (queue: readonly (readonly [number, number])[]): string =>
  `[${queue.map(([y, x]) => `(${y}, ${x})`).join(', ')}]`;
