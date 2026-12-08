import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { rotate180 } from '../../helpers/grid.js';
import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { linearConfigArb } from './arbitraries.fixture.js';
import { convConvolution } from './convolution.js';
import { convCorrelation } from './correlation.js';
import { EDGE_IMAGE, isSymmetric180, KERNEL_PRESETS } from './kernel.js';
import type { LinearConfig } from './linear.js';

describePlugin(convConvolution, {
  result: 'out',
  configs: linearConfigArb,
  frameCount: ({ image }) => image.length * (image[0]?.length ?? 0) + 3,
});

const output = (type: string, config: LinearConfig) =>
  runPlugin(type, config)
    .frames.at(-1)
    ?.grids.find((g) => g.id === 'out')?.data;

const config = (kernel: number[][]): LinearConfig => ({
  image: EDGE_IMAGE,
  kernel,
  padding: 'zero',
  clip: false,
});

describe('correlation vs convolution (US-06)', () => {
  it('AC1: an asymmetric kernel gets a frame showing w before and after the 180° rotation', () => {
    const frame = runPlugin('conv.convolution', config(KERNEL_PRESETS.sobel_x)).frames[1];
    expect(frame?.line).toBe(2);
    expect(frame?.phase).toBe('Putar kernel 180°');
    expect(frame?.grids.map((g) => g.id)).toEqual(['w', 'w_rot']);
    expect(frame?.grids[1]?.data).toEqual(rotate180(KERNEL_PRESETS.sobel_x));
    expect(frame?.grids[1]?.cells?.some((c) => c.state === 'mismatch')).toBe(true);
    expect(frame?.narration).toContain('tidak simetris');
  });

  it('an asymmetric kernel gives a different result (Sobel: sign flipped)', () => {
    const corr = output('conv.correlation', config(KERNEL_PRESETS.sobel_x));
    const conv = output('conv.convolution', config(KERNEL_PRESETS.sobel_x));
    expect(conv).not.toEqual(corr);
    expect(conv).toEqual(corr?.map((row) => row.map((v) => (v === null || v === 0 ? v : -v))));
  });

  it.each(['mean', 'gaussian', 'laplacian'] as const)(
    'AC2: the symmetric %s kernel gives the same result, and the narration says why',
    (preset) => {
      const kernel = KERNEL_PRESETS[preset];
      expect(output('conv.convolution', config(kernel))).toEqual(
        output('conv.correlation', config(kernel)),
      );
      const rotation = runPlugin('conv.convolution', config(kernel)).frames[1];
      expect(rotation?.narration).toContain('karena kernel ini simetris');
      expect(rotation?.grids[1]?.cells?.every((c) => c.state === 'match')).toBe(true);
    },
  );

  it('for random kernels: same result exactly when the kernel is symmetric', () => {
    fc.assert(
      fc.property(linearConfigArb, (c) => {
        if (isSymmetric180(c.kernel)) {
          expect(convConvolution.reference(c)).toEqual(convCorrelation.reference(c));
        } else {
          expect(convConvolution.reference(c)).toEqual(
            convCorrelation.reference({ ...c, kernel: rotate180(c.kernel) }),
          );
        }
      }),
      { numRuns: 100 },
    );
  });
});
