import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin, imageArb } from '../suite.fixture.js';
import { segRegionGrowing } from './region-growing.js';

const configArb = imageArb().chain((image) =>
  fc.record({
    image: fc.constant(image),
    seed: fc.record({
      y: fc.integer({ min: 0, max: image.length - 1 }),
      x: fc.integer({ min: 0, max: (image[0]?.length ?? 1) - 1 }),
    }),
    tolerance: fc.integer({ min: 0, max: 255 }),
    connectivity: fc.constantFrom(4 as const, 8 as const),
  }),
);

describePlugin(segRegionGrowing, {
  result: 'daerah',
  configs: configArb,
  frameCount: (config) =>
    segRegionGrowing
      .reference(config)
      .flat()
      .filter((v) => v === 1).length + 2,
});

describe('seg.region_growing', () => {
  it('grows over the dark gradient and stops at the bright object', () => {
    const region = segRegionGrowing.reference(segRegionGrowing.defaultConfig);
    expect(region.map((row) => row.slice(0, 3))).toEqual([
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
      [0, 0, 0],
    ]);
    expect(region.flat().filter((v) => v === 1)).toHaveLength(12);
  });

  it('a larger T leaks into the neighbouring region', () => {
    const wide = segRegionGrowing.reference({ ...segRegionGrowing.defaultConfig, tolerance: 110 });
    expect(wide[4]?.slice(0, 3)).toEqual([1, 1, 1]);
  });

  it('marks accepted neighbours match and rejected ones mismatch', () => {
    const { frames } = runPlugin('seg.region_growing', segRegionGrowing.defaultConfig);
    const states = frames.flatMap((f) => f.grids[0]?.cells ?? []).map((c) => c.state);
    expect(states).toContain('match');
    expect(states).toContain('mismatch');
    expect(frames[0]?.narration).toContain('0–45');
  });

  it('says when all neighbours are already in the region', () => {
    const { frames } = runPlugin('seg.region_growing', {
      image: [
        [5, 5],
        [5, 5],
      ],
      seed: { y: 0, x: 0 },
      tolerance: 0,
      connectivity: 4,
    });
    expect(frames[3]?.narration).toBe('Ambil (1, 0): semua tetangganya sudah masuk daerah.');
  });

  it('rejects a seed outside the image', () => {
    expect(
      segRegionGrowing.configSchema.safeParse({
        ...segRegionGrowing.defaultConfig,
        seed: { y: 5, x: 0 },
      }).success,
    ).toBe(false);
  });
});
