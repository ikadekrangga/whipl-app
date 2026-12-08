import fc from 'fast-check';

import type { Grid } from '../../helpers/grid.js';
import type { SE } from './common.js';

/** Random binary image, 3 ≤ H, W ≤ 10. */
export const binaryImageArb: fc.Arbitrary<Grid> = fc
  .record({ h: fc.integer({ min: 3, max: 10 }), w: fc.integer({ min: 3, max: 10 }) })
  .chain(({ h, w }) =>
    fc.array(fc.array(fc.integer({ min: 0, max: 1 }), { minLength: w, maxLength: w }), {
      minLength: h,
      maxLength: h,
    }),
  );

const customArb: fc.Arbitrary<SE> = fc
  .constantFrom(3, 5)
  .chain((k) =>
    fc.array(fc.array(fc.integer({ min: 0, max: 1 }), { minLength: k, maxLength: k }), {
      minLength: k,
      maxLength: k,
    }),
  )
  .filter((cells) => cells.some((row) => row.includes(1)))
  .map((cells) => ({ shape: 'custom' as const, cells }));

/** Presets and custom SEs (asymmetric ones included). */
export const seArb: fc.Arbitrary<SE> = fc.oneof(
  fc.record({
    shape: fc.constantFrom('square' as const, 'cross' as const),
    size: fc.constantFrom(3 as const, 5 as const),
  }),
  customArb,
);

export const morphConfigArb = fc.record({ image: binaryImageArb, se: seArb });
