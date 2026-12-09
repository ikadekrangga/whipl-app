// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';

import { PRIVATE_PATH_PREFIXES } from './lib/routes';
import { config, proxy } from './proxy';

function request(path: string, cookie?: string): NextRequest {
  return new NextRequest(`http://web.test${path}`, {
    headers: cookie === undefined ? {} : { cookie },
  });
}

describe('proxy', () => {
  it('sends a visitor without a session cookie to the login page, then back', () => {
    const response = proxy(request('/me/snippets?page=2'));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(
      'http://web.test/login?next=%2Fme%2Fsnippets%3Fpage%3D2',
    );
  });

  it.each(['whipl_sid=abc', '__Host-whipl_sid=abc'])('lets a request with %s through', (cookie) => {
    const response = proxy(request('/studio', cookie));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('runs on exactly the private pages', () => {
    expect(config.matcher).toEqual(
      PRIVATE_PATH_PREFIXES.flatMap((prefix) => [prefix, `${prefix}/:path*`]),
    );
  });
});
