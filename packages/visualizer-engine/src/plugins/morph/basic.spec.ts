import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { morphConfigArb } from './arbitraries.fixture.js';
import { morphDilation, morphErosion } from './basic.js';
import { seMatrix } from './common.js';
import { BLOCK_IMAGE } from './images.js';

const area = ({ image }: { image: number[][] }) => image.length * (image[0]?.length ?? 0);

describePlugin(morphErosion, {
  result: 'out',
  configs: morphConfigArb,
  frameCount: (c) => area(c) + 2,
});
describePlugin(morphDilation, {
  result: 'out',
  configs: morphConfigArb,
  frameCount: (c) => area(c) + 2,
});

const subset = (a: number[][], b: number[][]) =>
  a.every((row, y) => row.every((v, x) => v <= (b[y]?.[x] ?? 0)));

describe('erosion and dilation', () => {
  it('erosion ⊆ A ⊆ dilation for every SE that contains its origin', () => {
    fc.assert(
      fc.property(
        morphConfigArb.filter(({ se }) => {
          const b = seMatrix(se);
          const p = Math.floor(b.length / 2);
          return b[p]?.[p] === 1;
        }),
        (config) => {
          expect(subset(morphErosion.reference(config), config.image)).toBe(true);
          expect(subset(config.image, morphDilation.reference(config))).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('the 7×7 default erodes to the 2×2 core and drops the noise pixel', () => {
    expect(
      morphErosion.reference({ image: BLOCK_IMAGE, se: { shape: 'square', size: 3 } }),
    ).toEqual([
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
    ]);
  });

  it('marks every SE position match or mismatch and highlights the 3×3 window on pad (US-04 AC1)', () => {
    const { frames } = runPlugin('morph.erosion', morphErosion.defaultConfig);
    const step3 = frames[3];
    const padGrid = step3?.grids.find((g) => g.id === 'pad');
    expect(padGrid?.data).toHaveLength(9);
    expect(padGrid?.cells?.filter((c) => c.state === 'window')).toHaveLength(9);
    expect(
      padGrid?.cells?.filter((c) => c.state === 'match' || c.state === 'mismatch'),
    ).toHaveLength(9);
    expect(step3?.line).toBe(5);
    expect(frames[0]?.narration).toContain('objek = 1 (putih)');
  });

  it('dilation uses the reflected SE (asymmetric custom SE)', () => {
    const image = [
      [0, 0, 0],
      [0, 1, 0],
      [0, 0, 0],
    ];
    const se = {
      shape: 'custom' as const,
      cells: [
        [0, 0, 0],
        [0, 1, 1],
        [0, 0, 0],
      ],
    };
    // B = {(0,0), (0,1)} → A ⊕ B = {(1,1), (1,2)}.
    expect(morphDilation.reference({ image, se })).toEqual([
      [0, 0, 0],
      [0, 1, 1],
      [0, 0, 0],
    ]);
    const frame = runPlugin('morph.dilation', { image, se }).frames[1];
    expect(frame?.grids.find((g) => g.id === 'B_ref')?.data).toEqual([
      [0, 0, 0],
      [1, 1, 0],
      [0, 0, 0],
    ]);
  });

  it('narrates the erosion outcome', () => {
    const { frames } = runPlugin('morph.erosion', morphErosion.defaultConfig);
    const hit = frames.find((f) => f.vars['y'] === '2' && f.vars['x'] === '2');
    expect(hit?.narration).toBe('Semua 9 sel SE menimpa 1 → out[2, 2] = 1.');
    const dil = runPlugin('morph.dilation', morphDilation.defaultConfig).frames[1];
    expect(dil?.narration).toBe('1 dari 9 sel SE refleksi menimpa 1 → out[0, 0] = 1.');
  });
});
