import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { linearConfigArb } from './arbitraries.fixture.js';
import { convCorrelation } from './correlation.js';
import { EDGE_IMAGE, KERNEL_PRESETS } from './kernel.js';

describePlugin(convCorrelation, {
  result: 'out',
  configs: linearConfigArb,
  frameCount: ({ image }) => image.length * (image[0]?.length ?? 0) + 2,
});

describe('conv.correlation frames', () => {
  const trace = runPlugin('conv.correlation', {
    image: EDGE_IMAGE,
    kernel: KERNEL_PRESETS.sobel_x,
    padding: 'zero',
    clip: false,
  });

  it('shows the element products and puts their sum in vars', () => {
    // Pixel (1, 2): window columns 1..3 of rows 0..2 → [10 10 200] per row.
    const frame = trace.frames.find((f) => f.vars['y'] === '1' && f.vars['x'] === '2');
    const products = frame?.grids.find((g) => g.id === 'produk')?.data;
    expect(products).toEqual([
      [-10, 0, 200],
      [-20, 0, 400],
      [-10, 0, 200],
    ]);
    expect(frame?.vars['jumlah']).toBe('760');
  });

  it('keeps negative values when clip is off', () => {
    const out = trace.frames.at(-1)?.grids.find((g) => g.id === 'out')?.data;
    expect(out?.flat().some((v) => v !== null && v < 0)).toBe(true);
    expect(trace.frames.at(-1)?.line).toBeNull();
  });

  it('clips to 0–255 on the last frame when clip is on', () => {
    const clipped = runPlugin('conv.correlation', {
      image: EDGE_IMAGE,
      kernel: KERNEL_PRESETS.sobel_x,
      padding: 'zero',
      clip: true,
    });
    const last = clipped.frames.at(-1);
    expect(last?.line).toBe(6);
    expect(last?.grids.find((g) => g.id === 'out')?.dtype).toBe('uint8');
    expect(
      last?.grids
        .find((g) => g.id === 'out')
        ?.data.flat()
        .every((v) => v !== null && v >= 0 && v <= 255),
    ).toBe(true);
  });

  it('says whether the kernel is symmetric', () => {
    expect(trace.frames[0]?.narration).toContain('tidak simetris');
    const mean = runPlugin('conv.correlation', {
      image: EDGE_IMAGE,
      kernel: KERNEL_PRESETS.mean,
      padding: 'replicate',
      clip: false,
    });
    expect(mean.frames[0]?.narration).toContain('sama dengan konvolusi');
  });
});
