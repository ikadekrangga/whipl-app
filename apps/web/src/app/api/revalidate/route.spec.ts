// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { secretMatches } from '../../../lib/secret';
import { POST } from './route';

const next = vi.hoisted(() => ({ revalidateTag: vi.fn(), revalidatePath: vi.fn() }));
vi.mock('next/cache', () => next);
const SECRET = 'a-revalidate-secret-of-at-least-32-characters';
vi.mock('../../../lib/env', () => ({ getEnv: () => ({ REVALIDATE_SECRET: SECRET }) }));

const body = { tags: ['catalog', 'series:erosi'], paths: ['/series', '/series/erosi'] };

function request(secret: string | null, payload: unknown = body): Request {
  return new Request('http://web/api/revalidate', {
    method: 'POST',
    headers: secret === null ? {} : { 'x-revalidate-secret': secret },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
}

beforeEach(() => {
  next.revalidateTag.mockClear();
  next.revalidatePath.mockClear();
});

describe('POST /api/revalidate', () => {
  it.each([
    ['no secret', null],
    ['a wrong secret', 'wrong'],
    ['a secret that only starts right', SECRET.slice(0, 10)],
    ['an empty secret', ''],
  ])('answers 401 to %s and revalidates nothing', async (_name, secret) => {
    const response = await POST(request(secret));
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ status: 401, code: 'unauthenticated' });
    expect(next.revalidateTag).not.toHaveBeenCalled();
    expect(next.revalidatePath).not.toHaveBeenCalled();
  });

  it('expires the tags and paths it is given', async () => {
    const response = await POST(request(SECRET));
    expect(response.status).toBe(200);
    expect(next.revalidateTag.mock.calls).toEqual([
      ['catalog', { expire: 0 }],
      ['series:erosi', { expire: 0 }],
    ]);
    expect(next.revalidatePath.mock.calls).toEqual([['/series'], ['/series/erosi']]);
  });

  it('rejects a body that is not JSON (400) or not a revalidation request (422)', async () => {
    expect((await POST(request(SECRET, '{'))).status).toBe(400);
    expect((await POST(request(SECRET, { tags: ['me'], paths: [] }))).status).toBe(422);
    expect(next.revalidateTag).not.toHaveBeenCalled();
  });
});

it('secretMatches compares whole values', () => {
  expect(secretMatches(SECRET, SECRET)).toBe(true);
  expect(secretMatches(`${SECRET}x`, SECRET)).toBe(false);
  expect(secretMatches('', SECRET)).toBe(false);
});
