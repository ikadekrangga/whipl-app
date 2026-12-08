import { describe, expect, it } from 'vitest';

import { seriesListQuerySchema, slugSchema } from './catalog.js';

describe('catalog schemas', () => {
  it.each(['erosi', 'array-loop-fundamentals', 's3'])('accepts the slug %s', (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(true);
  });

  it.each(['', 'Erosi', 'a_b', '-a', 'a--b', 'a'.repeat(101)])('rejects the slug "%s"', (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(false);
  });

  it('GET /series accepts only ?category', () => {
    expect(seriesListQuerySchema.parse({ category: 'pemrograman-dasar' })).toEqual({
      category: 'pemrograman-dasar',
    });
    expect(seriesListQuerySchema.parse({})).toEqual({});
    expect(seriesListQuerySchema.safeParse({ sort: 'title' }).success).toBe(false);
  });
});
