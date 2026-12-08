import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { imageArb } from '../suite.fixture.js';
import { describePlugin } from '../suite.fixture.js';
import { labelsReference, segConnectedComponents } from './connected-components.js';

const configArb = fc.record({
  image: imageArb(1),
  connectivity: fc.constantFrom(4 as const, 8 as const),
});

const components = (labels: number[][]) => Math.max(0, ...labels.flat());
const foreground = (image: number[][]) => image.flat().filter((v) => v === 1).length;

describePlugin(segConnectedComponents, {
  result: 'L',
  configs: configArb,
  frameCount: (config) => components(labelsReference(config)) + foreground(config.image) + 2,
});

describe('seg.connected_components', () => {
  it('counts the same components as the union-find reference (200 random images)', () => {
    fc.assert(
      fc.property(configArb, (config) => {
        const trace = runPlugin('seg.connected_components', config);
        expect(Number(trace.frames.at(-1)?.vars['komponen'])).toBe(
          components(labelsReference(config)),
        );
      }),
      { numRuns: 200 },
    );
  });

  it('diagonal neighbours join only with 8-connectivity', () => {
    const { image } = segConnectedComponents.defaultConfig;
    expect(components(labelsReference({ image, connectivity: 4 }))).toBe(5);
    expect(components(labelsReference({ image, connectivity: 8 }))).toBe(4);
  });

  it('shows the queue in vars and the labels as numbers', () => {
    const { frames } = runPlugin('seg.connected_components', segConnectedComponents.defaultConfig);
    expect(frames[1]?.vars).toMatchObject({ label: '1', antrean: '[(0, 0)]' });
    expect(frames[2]?.vars['antrean']).toBe('[(0, 1), (1, 0)]');
    expect(frames.at(-1)?.grids.find((g) => g.id === 'L')?.data[5]).toEqual([4, 4, 0, 0, 5, 5]);
    expect(frames.some((f) => f.narration?.includes('tidak ada tetangga baru'))).toBe(true);
  });
});
