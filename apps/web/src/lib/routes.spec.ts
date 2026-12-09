import { describe, expect, it } from 'vitest';

import { isPrivatePath, loginHref } from './routes';

describe('isPrivatePath', () => {
  it.each(['/me', '/me/snippets', '/me?tab=1', '/studio', '/studio/lessons/1#preview'])(
    '%s is private',
    (path) => {
      expect(isPrivatePath(path)).toBe(true);
    },
  );

  it.each(['/', '/series/me', '/meetups', '/studios', '/login?next=/me'])(
    '%s is public',
    (path) => {
      expect(isPrivatePath(path)).toBe(false);
    },
  );
});

describe('loginHref', () => {
  it('encodes the return path', () => {
    expect(loginHref('/me/snippets?page=2')).toBe('/login?next=%2Fme%2Fsnippets%3Fpage%3D2');
  });
});
