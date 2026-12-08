import { categories } from './categories.js';
import { arrayLoopSeries } from './s1-array-loop.js';
import { convolutionSeries } from './s2-konvolusi.js';
import { morphologySeries } from './s3-morfologi.js';
import { segmentationSeries } from './s4-segmentasi.js';
import type { SeedSeries, SeedUser } from './types.js';

export { categories };

/** PRD.md §5.2: S1–S4. */
export const series: SeedSeries[] = [
  arrayLoopSeries,
  convolutionSeries,
  morphologySeries,
  segmentationSeries,
];

/** DATABASE_DESIGN.md §7: created only when NODE_ENV !== 'production'. */
export const devUsers: SeedUser[] = [
  { email: 'admin@whipl.local', displayName: 'Admin Dev', role: 'admin' },
  { email: 'author@whipl.local', displayName: 'Author Dev', role: 'author' },
  { email: 'learner@whipl.local', displayName: 'Learner Dev', role: 'learner' },
];
