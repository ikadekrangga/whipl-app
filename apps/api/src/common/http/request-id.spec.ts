import type { IncomingMessage } from 'node:http';

import { describe, expect, it } from 'vitest';

import { requestIdFor } from './request-id.js';

const withHeader = (value?: string | string[]) =>
  ({ headers: value === undefined ? {} : { 'x-request-id': value } }) as IncomingMessage;

describe('requestIdFor', () => {
  it('keeps the Nginx $request_id format', () => {
    expect(requestIdFor(withHeader('0123456789abcdef0123456789abcdef'))).toBe(
      '0123456789abcdef0123456789abcdef',
    );
  });

  it.each([
    ['missing', undefined],
    ['too short', 'abc'],
    ['too long', 'a'.repeat(129)],
    ['log injection', 'x\n{"level":"fatal"}'],
    ['repeated header', ['aaaaaaaa', 'bbbbbbbb']],
  ])('replaces a %s header with a UUID v7', (_case, value) => {
    expect(requestIdFor(withHeader(value))).toMatch(/^[0-9a-f-]{36}$/);
  });
});
