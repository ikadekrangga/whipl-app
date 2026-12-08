import { describe, expect, it } from 'vitest';

import { decodeCursor, encodeCursor, toPage } from './cursor.js';

const ID = '0193a1b2-0000-7000-8000-000000000001';

describe('cursor', () => {
  it('round-trips (at, id)', () => {
    const at = new Date('2026-12-08T10:00:00.123Z');
    expect(decodeCursor(encodeCursor({ at, id: ID }))).toEqual({ at, id: ID });
  });

  it.each([
    'rusak',
    Buffer.from(`bukan-tanggal|${ID}`).toString('base64url'),
    Buffer.from('2026-12-08T10:00:00.000Z|bukan-uuid').toString('base64url'),
    Buffer.from(`2026-12-08T10:00:00.000Z|${ID}|lebih`).toString('base64url'),
  ])('rejects %s with 400 bad_request', (cursor) => {
    expect(() => decodeCursor(cursor)).toThrow(expect.objectContaining({ code: 'bad_request' }));
  });

  it('toPage cuts at limit and points the cursor at the last item', () => {
    const at = new Date('2026-12-08T10:00:00.000Z');
    const rows = [1, 2, 3].map((n) => ({ n, at, id: ID }));
    const page = toPage(
      rows,
      2,
      (r) => r,
      (r) => r.n,
    );
    expect(page.items).toEqual([1, 2]);
    expect(page.nextCursor).toBe(encodeCursor({ at, id: ID }));
    expect(
      toPage(
        rows,
        3,
        (r) => r,
        (r) => r.n,
      ).nextCursor,
    ).toBeNull();
  });
});
