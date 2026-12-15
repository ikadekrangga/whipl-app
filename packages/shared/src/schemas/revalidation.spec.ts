import { describe, expect, it } from 'vitest';

import { revalidateRequestSchema } from './revalidation.js';

const id = '01900000-0000-7000-8000-000000000001';

describe('revalidateRequestSchema', () => {
  it('accepts the tags and paths the API sends', () => {
    const request = {
      tags: ['catalog', 'series:konvolusi-filter', `lesson:${id}`],
      paths: ['/series', '/series/konvolusi-filter', '/series/konvolusi-filter/erosi'],
    };
    expect(revalidateRequestSchema.parse(request)).toEqual(request);
  });

  it.each([
    { tags: ['me'], paths: [] },
    { tags: ['series:../x'], paths: [] },
    { tags: ['lesson:1'], paths: [] },
    { tags: [], paths: ['/'] },
    { tags: [], paths: ['/me/progress'] },
    { tags: [], paths: ['/series/a/b/c'] },
    { tags: [], paths: ['https://evil.example/series'] },
    { tags: [], paths: [], extra: true },
    { tags: 'catalog', paths: [] },
  ])('rejects %j', (body) => {
    expect(revalidateRequestSchema.safeParse(body).success).toBe(false);
  });

  it('caps the number of entries', () => {
    expect(
      revalidateRequestSchema.safeParse({ tags: Array(101).fill('catalog'), paths: [] }).success,
    ).toBe(false);
  });
});
