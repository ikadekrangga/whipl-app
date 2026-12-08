import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { morphConfigArb } from './arbitraries.fixture.js';
import { morphClosing, morphOpening } from './compound.js';

const area = ({ image }: { image: number[][] }) => image.length * (image[0]?.length ?? 0);

describePlugin(morphOpening, {
  result: 'out',
  configs: morphConfigArb,
  frameCount: (c) => 2 * area(c) + 2,
});
describePlugin(morphClosing, {
  result: 'out',
  configs: morphConfigArb,
  frameCount: (c) => 2 * area(c) + 2,
});

describe('opening and closing', () => {
  it('opening is idempotent: (A ∘ B) ∘ B = A ∘ B', () => {
    fc.assert(
      fc.property(morphConfigArb, (config) => {
        const once = morphOpening.reference(config);
        expect(morphOpening.reference({ ...config, image: once })).toEqual(once);
      }),
      { numRuns: 200 },
    );
  });

  it('closing is idempotent too', () => {
    fc.assert(
      fc.property(morphConfigArb, (config) => {
        const once = morphClosing.reference(config);
        expect(morphClosing.reference({ ...config, image: once })).toEqual(once);
      }),
      { numRuns: 200 },
    );
  });

  it('tags the two halves with the phases Erosi and Dilasi', () => {
    const { frames } = runPlugin('morph.opening', morphOpening.defaultConfig);
    const phases = frames.map((f) => f.phase ?? '-');
    expect(phases[0]).toBe('-');
    expect(phases.slice(1, 50)).toEqual(new Array<string>(49).fill('Erosi'));
    expect(phases.slice(50, 99)).toEqual(new Array<string>(49).fill('Dilasi'));
    const closing = runPlugin('morph.closing', morphClosing.defaultConfig).frames;
    expect(closing[1]?.phase).toBe('Dilasi');
    expect(closing.at(-2)?.phase).toBe('Erosi');
  });

  it('opening removes the noise pixel; closing fills the hole', () => {
    expect(morphOpening.reference(morphOpening.defaultConfig)[3]?.[6]).toBe(0);
    expect(morphClosing.reference(morphClosing.defaultConfig)[3]?.[3]).toBe(1);
  });
});
