import { describe, expect, it } from 'vitest';

import { adminUserUpdateSchema, auditLogListQuerySchema } from './admin-users.js';

describe('admin user schemas', () => {
  it('a user update needs role or status, nothing else', () => {
    expect(adminUserUpdateSchema.parse({ role: 'author' })).toEqual({ role: 'author' });
    expect(adminUserUpdateSchema.safeParse({}).success).toBe(false);
    expect(adminUserUpdateSchema.safeParse({ email: 'a@b.c' }).success).toBe(false);
  });

  it('audit log filters: from must not be after to (compared as times, not text)', () => {
    const ok = auditLogListQuerySchema.safeParse({
      from: '2026-12-09T10:00:00+07:00',
      to: '2026-12-09T04:00:00Z',
    });
    expect(ok.success).toBe(true);
    const reversed = auditLogListQuerySchema.safeParse({
      from: '2026-12-09T00:00:00Z',
      to: '2026-12-01T00:00:00Z',
    });
    expect(reversed.error?.issues[0]?.path).toEqual(['to']);
    expect(auditLogListQuerySchema.parse({}).limit).toBe(20);
    expect(auditLogListQuerySchema.safeParse({ cursor: '12a' }).success).toBe(false);
  });
});
