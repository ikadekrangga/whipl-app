import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { runPlugin } from '../../run.js';
import { describePlugin } from '../suite.fixture.js';
import { histogram, otsuReference, segOtsu } from './otsu.js';

const configArb = fc.constantFrom(8 as const, 16 as const, 256 as const).chain((levels) =>
  fc.record({
    image: fc
      .record({ h: fc.integer({ min: 2, max: 10 }), w: fc.integer({ min: 2, max: 10 }) })
      .chain(({ h, w }) =>
        fc.array(
          fc.array(fc.integer({ min: 0, max: levels - 1 }), { minLength: w, maxLength: w }),
          {
            minLength: h,
            maxLength: h,
          },
        ),
      ),
    levels: fc.constant(levels),
  }),
);

describePlugin(segOtsu, {
  result: 'out',
  configs: configArb,
  frameCount: ({ levels }) => levels + 1,
});

const optimalT = (config: Parameters<typeof segOtsu.run>[0]) =>
  Number(runPlugin('seg.otsu', config).frames.at(-1)?.vars['T_opt']);

describe('seg.otsu', () => {
  it('picks the same T as the within-class-variance reference on 200 random histograms', () => {
    fc.assert(
      fc.property(configArb, (config) => {
        expect(optimalT(config)).toBe(otsuReference(config.image, config.levels));
      }),
      { numRuns: 200 },
    );
  });

  it('splits the default bimodal image between the two modes', () => {
    expect(optimalT(segOtsu.defaultConfig)).toBe(2);
    const last = runPlugin('seg.otsu', segOtsu.defaultConfig).frames.at(-1);
    expect(last?.narration).toContain('T optimal = 2');
  });

  it('breaks ties with the smallest T and says so', () => {
    // Every T in 0..6 gives the same classes {0} and {7}.
    const trace = runPlugin('seg.otsu', {
      image: [
        [0, 0],
        [7, 7],
      ],
      levels: 8,
    });
    expect(trace.frames.at(-1)?.vars['T_opt']).toBe('0');
    expect(trace.frames[2]?.narration).toContain('T terkecil dipertahankan');
    expect(trace.frames.at(-1)?.narration).toContain('dipilih T terkecil');
  });

  it('shows the histogram as one grid row and the variance in vars', () => {
    const frame = runPlugin('seg.otsu', segOtsu.defaultConfig).frames[3];
    expect(frame?.grids[0]?.data).toEqual([histogram(segOtsu.defaultConfig.image, 8)]);
    expect(frame?.vars).toMatchObject({ T: '2', T_opt: '2' });
    expect(Number(frame?.vars['var_b'])).toBeGreaterThan(0);
  });

  it('reports an empty class, and rejects values outside the levels', () => {
    expect(runPlugin('seg.otsu', segOtsu.defaultConfig).frames[1]?.narration).toContain(
      'kelas kosong',
    );
    expect(
      segOtsu.configSchema.safeParse({
        image: [
          [0, 8],
          [1, 2],
        ],
        levels: 8,
      }).success,
    ).toBe(false);
  });
});
