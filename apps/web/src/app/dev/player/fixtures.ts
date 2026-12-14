import type { Cell, Frame, Trace } from '@whipl/visualizer-engine';

/** Built-in plugins on their default config (US-04, US-05). */
export const BUILTIN_FIXTURES = {
  erosion: 'morph.erosion',
  pointwise: 'loop.pointwise',
  convolution: 'conv.convolution',
  // The same trace, with the Web Worker taking over after 10 frames.
  worker: 'morph.erosion',
} as const;

export const FIXTURES = ['erosion', 'pointwise', 'convolution', 'worker', 'perf'] as const;
export type Fixture = (typeof FIXTURES)[number];

export function isFixture(value: string | undefined): value is Fixture {
  return (FIXTURES as readonly string[]).includes(value ?? '');
}

const PERF_FRAMES = 2000;
const PERF_SIZE = 10;

/** NFR-03: 2,000 frames on a 10×10 grid, a 3×3 window sweeping it while the output fills in. */
export function perfTrace(): Trace {
  const input = Array.from({ length: PERF_SIZE }, (_, r) =>
    Array.from({ length: PERF_SIZE }, (_, c) => (r * 31 + c * 17) % 256),
  );
  const frames: Frame[] = [];
  for (let index = 0; index < PERF_FRAMES; index++) {
    const position = index % (PERF_SIZE * PERF_SIZE);
    const r = Math.floor(position / PERF_SIZE);
    const c = position % PERF_SIZE;
    const window: Cell[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const wr = r + dr;
        const wc = c + dc;
        if (wr >= 0 && wr < PERF_SIZE && wc >= 0 && wc < PERF_SIZE) {
          window.push({ r: wr, c: wc, state: 'window' });
        }
      }
    }
    const out = input.map((row, rr) =>
      row.map((value, cc) => (rr * PERF_SIZE + cc <= position ? 255 - value : null)),
    );
    frames.push({
      index,
      line: (index % 4) + 1,
      narration: `Langkah ${index}: memproses baris ${r} kolom ${c}.`,
      vars: { i: String(r), j: String(c) },
      grids: [
        { id: 'img', data: input, dtype: 'uint8', cells: [...window, { r, c, state: 'current' }] },
        { id: 'out', data: out, dtype: 'uint8', cells: [{ r, c, state: 'written' }] },
      ],
    });
  }
  return {
    source: 'builtin',
    code: [
      'for i in range(H):',
      '  for j in range(W):',
      '    v = img[i, j]',
      '    out[i, j] = 255 - v',
    ],
    frames,
    status: 'ok',
  };
}
