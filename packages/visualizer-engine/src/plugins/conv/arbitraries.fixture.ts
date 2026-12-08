import fc from 'fast-check';

import type { Grid } from '../../helpers/grid.js';
import { imageArb } from '../suite.fixture.js';
import type { LinearConfig } from './linear.js';

/** Random 3×3 or 5×5 kernel, values in −99..99 with one decimal. */
export const kernelArb: fc.Arbitrary<Grid> = fc.constantFrom(3, 5).chain((k) =>
  fc.array(
    fc.array(
      fc.integer({ min: -990, max: 990 }).map((v) => v / 10),
      { minLength: k, maxLength: k },
    ),
    { minLength: k, maxLength: k },
  ),
);

export const linearConfigArb: fc.Arbitrary<LinearConfig> = fc.record({
  image: imageArb(),
  kernel: kernelArb,
  padding: fc.constantFrom('zero' as const, 'replicate' as const),
  clip: fc.boolean(),
});
