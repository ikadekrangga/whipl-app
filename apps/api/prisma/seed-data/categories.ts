import type { SeedCategory } from './types.js';

export const categories: SeedCategory[] = [
  {
    slug: 'pemrograman-dasar',
    name: 'Pemrograman Dasar',
    description: 'Array, indexing, dan loop sebagai fondasi pengolahan citra.',
    orderIndex: 0,
  },
  {
    slug: 'pengolahan-citra-digital',
    name: 'Pengolahan Citra Digital',
    description: 'Filter spasial, morfologi, dan segmentasi citra.',
    orderIndex: 1,
  },
];
