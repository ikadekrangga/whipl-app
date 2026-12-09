import { describe, expect, it } from 'vitest';

import { safeNextPath } from './next-path';

describe('safeNextPath', () => {
  it.each([
    ['/me', '/me'],
    ['/series/konvolusi?step=3#grid', '/series/konvolusi?step=3#grid'],
    ['/me/../studio', '/studio'],
  ])('keeps the internal path %s', (next, expected) => {
    expect(safeNextPath(next)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    '',
    'https://evil.com',
    'http://evil.com/me',
    '//evil.com',
    '///evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    '/\tevil.com',
    'javascript:alert(1)',
    'me',
    '%2F%2Fevil.com',
  ])('falls back to / for %s', (next) => {
    expect(safeNextPath(next)).toBe('/');
  });
});
