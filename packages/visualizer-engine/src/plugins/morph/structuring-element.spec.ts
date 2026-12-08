import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { binaryImageArb, seArb } from './arbitraries.fixture.js';
import { morphStructuringElement } from './structuring-element.js';

describePlugin(morphStructuringElement, {
  result: 'translasi',
  configs: fc.record({ image: binaryImageArb, se: seArb }).chain(({ image, se }) =>
    fc.record({
      image: fc.constant(image),
      se: fc.constant(se),
      y: fc.integer({ min: 0, max: image.length - 1 }),
      x: fc.integer({ min: 0, max: (image[0]?.length ?? 1) - 1 }),
    }),
  ),
  frameCount: () => 4,
});

describe('morph.structuring_element', () => {
  it('clips the translated SE to the image at the corner', () => {
    const image = [
      [1, 1, 0],
      [1, 0, 0],
      [0, 0, 0],
    ];
    const trace = runPlugin('morph.structuring_element', {
      image,
      se: { shape: 'square', size: 3 },
      y: 0,
      x: 0,
    });
    expect(trace.frames.at(-1)?.grids.find((g) => g.id === 'translasi')?.data).toEqual([
      [1, 1, 0],
      [1, 1, 0],
      [0, 0, 0],
    ]);
    expect(trace.frames.at(-1)?.narration).toContain('3 menimpa objek');
  });

  it('shows whether the reflection changes the SE', () => {
    const base = morphStructuringElement.defaultConfig;
    expect(runPlugin('morph.structuring_element', base).frames[2]?.narration).toContain('B̂ = B');
    const custom = {
      ...base,
      se: {
        shape: 'custom' as const,
        cells: [
          [1, 1, 0],
          [0, 1, 0],
          [0, 0, 0],
        ],
      },
    };
    expect(runPlugin('morph.structuring_element', custom).frames[2]?.narration).toContain(
      'tidak simetris',
    );
  });

  it('rejects z outside the image', () => {
    expect(
      morphStructuringElement.configSchema.safeParse({
        ...morphStructuringElement.defaultConfig,
        y: 7,
      }).success,
    ).toBe(false);
  });
});
