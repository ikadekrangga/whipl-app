import { describe, expect, it } from 'vitest';

import { etagOf, matchesIfNoneMatch } from './public-cache.interceptor.js';

describe('ETag helpers', () => {
  const etag = etagOf('{"items":[]}');

  it('is a quoted, stable hash of the body', () => {
    expect(etag).toMatch(/^"[\w-]{43}"$/);
    expect(etagOf('{"items":[]}')).toBe(etag);
    expect(etagOf('{"items":[1]}')).not.toBe(etag);
  });

  it.each([
    [etag, true],
    [`W/${etag}`, true],
    [`"other", ${etag}`, true],
    ['*', true],
    ['"other"', false],
    [undefined, false],
  ])('If-None-Match %s → %s', (header, expected) => {
    expect(matchesIfNoneMatch(header, etag)).toBe(expected);
  });
});
