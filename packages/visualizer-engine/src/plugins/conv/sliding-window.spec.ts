import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin, imageArb } from '../suite.fixture.js';
import { convSlidingWindow } from './sliding-window.js';

const outSize = (n: number, size: number, padding: string) =>
  padding === 'none' ? n - size + 1 : n;

describePlugin(convSlidingWindow, {
  result: 'out',
  configs: fc
    .record({
      size: fc.constantFrom(3 as const, 5 as const),
      padding: fc.constantFrom('none' as const, 'zero' as const, 'replicate' as const),
    })
    .chain(({ size, padding }) =>
      fc.record({
        image: imageArb().filter(
          (img) => padding !== 'none' || (img.length >= size && (img[0]?.length ?? 0) >= size),
        ),
        size: fc.constant(size),
        padding: fc.constant(padding),
      }),
    ),
  frameCount: ({ image, size, padding }) =>
    outSize(image.length, size, padding) * outSize(image[0]?.length ?? 0, size, padding) + 2,
});

describe('conv.sliding_window', () => {
  const image = Array.from({ length: 5 }, (_, y) => Array.from({ length: 5 }, (_, x) => y * 5 + x));

  it('without padding the output shrinks to (H − k + 1) × (W − k + 1)', () => {
    const trace = runPlugin('conv.sliding_window', { image, size: 3, padding: 'none' });
    expect(trace.frames.at(-1)?.grids.find((g) => g.id === 'out')?.data).toEqual([
      [6, 7, 8],
      [11, 12, 13],
      [16, 17, 18],
    ]);
    expect(trace.frames[0]?.narration).toContain('menyusut dari 5×5 menjadi 3×3');
  });

  it('refuses no padding when the window does not fit', () => {
    const small = [
      [1, 2],
      [3, 4],
    ];
    expect(
      convSlidingWindow.configSchema.safeParse({ image: small, size: 3, padding: 'none' }).success,
    ).toBe(false);
    expect(
      convSlidingWindow.configSchema.safeParse({ image: small, size: 3, padding: 'zero' }).success,
    ).toBe(true);
  });
});
