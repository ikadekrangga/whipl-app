import type { Cell, CellState } from '../protocol.js';

/** A 2D numeric array, row-major: grid[row][col]. */
export type Grid = number[][];

/** Padding modes offered to learners (PRD §FR-02: zero / replicate). */
export type PadMode = 'zero' | 'replicate';

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

function assertRectangular(img: Grid): void {
  const width = img[0]?.length ?? 0;
  if (img.length === 0 || width === 0 || img.some((row) => row.length !== width)) {
    throw new RangeError('grid must be a non-empty rectangle');
  }
}

/** Deep copy. */
export function clone(img: Grid): Grid {
  return img.map((row) => [...row]);
}

export function zeros(height: number, width: number): Grid {
  return Array.from({ length: height }, () => new Array<number>(width).fill(0));
}

/**
 * Adds `size` cells on every side: zeros, or the nearest edge value (replicate,
 * like numpy.pad mode="edge").
 */
export function pad(img: Grid, size: number, mode: PadMode): Grid {
  assertRectangular(img);
  if (!Number.isInteger(size) || size < 0) throw new RangeError('pad size must be an integer ≥ 0');
  const height = img.length;
  const width = img[0]?.length ?? 0;
  return Array.from({ length: height + 2 * size }, (_, y) =>
    Array.from({ length: width + 2 * size }, (_, x) => {
      const sy = y - size;
      const sx = x - size;
      const inside = sy >= 0 && sy < height && sx >= 0 && sx < width;
      if (!inside && mode === 'zero') return 0;
      return img[clamp(sy, 0, height - 1)]?.[clamp(sx, 0, width - 1)] ?? 0;
    }),
  );
}

/** Copy of the h×w block whose top-left cell is (y, x), like img[y:y+h, x:x+w]. */
export function window(img: Grid, y: number, x: number, h: number, w: number): Grid {
  assertRectangular(img);
  const width = img[0]?.length ?? 0;
  if (y < 0 || x < 0 || h < 1 || w < 1 || y + h > img.length || x + w > width) {
    throw new RangeError(`window (${y},${x}) ${h}×${w} is outside the ${img.length}×${width} grid`);
  }
  return img.slice(y, y + h).map((row) => row.slice(x, x + w));
}

/** Kernel rotated by 180° (flip both axes): convolution = correlation with rotate180(k). */
export function rotate180(k: Grid): Grid {
  return k.map((row) => [...row].reverse()).reverse();
}

/** Cell states for an h×w block starting at (r, c) — e.g. the window under a kernel. */
export function cellsOf(state: CellState, r: number, c: number, h = 1, w = 1): Cell[] {
  const cells: Cell[] = [];
  for (let dr = 0; dr < h; dr += 1) {
    for (let dc = 0; dc < w; dc += 1) cells.push({ r: r + dr, c: c + dc, state });
  }
  return cells;
}
