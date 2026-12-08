import { describe, expect, it } from 'vitest';

import { loginRequestSchema, publicUserSchema, registerRequestSchema } from './auth.js';

const valid = { email: 'kadek@example.com', password: 'minimal10karakter', displayName: 'Kadek' };

describe('registerRequestSchema', () => {
  it('normalises email (trim + lowercase) and display name (trim)', () => {
    const parsed = registerRequestSchema.parse({
      ...valid,
      email: '  Kadek@Example.COM ',
      displayName: '  Kadek  ',
    });
    expect(parsed).toEqual(valid);
  });

  it.each([
    ['password shorter than 10', { password: 'a'.repeat(9) }, 'Password minimal 10 karakter'],
    ['password longer than 128', { password: 'a'.repeat(129) }, 'Password maksimal 128 karakter'],
    ['invalid email', { email: 'bukan-email' }, 'Format email tidak valid'],
    ['email over 254', { email: `${'a'.repeat(250)}@x.id` }, 'Email maksimal 254 karakter'],
    ['display name of 1 char', { displayName: ' K ' }, 'Nama tampilan minimal 2 karakter'],
    ['display name over 50', { displayName: 'K'.repeat(51) }, 'Nama tampilan maksimal 50 karakter'],
  ])('rejects %s with an Indonesian message', (_name, patch, message) => {
    const result = registerRequestSchema.safeParse({ ...valid, ...patch });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toContain(message);
  });

  it('accepts any composition: 10 lowercase letters are enough (NIST)', () => {
    expect(registerRequestSchema.safeParse({ ...valid, password: 'abcdefghij' }).success).toBe(
      true,
    );
  });

  it('rejects unknown fields (e.g. a client trying to set role)', () => {
    expect(registerRequestSchema.safeParse({ ...valid, role: 'admin' }).success).toBe(false);
  });
});

describe('loginRequestSchema', () => {
  it('accepts a short password (the rule is not revealed at login)', () => {
    expect(loginRequestSchema.parse({ email: 'A@B.CO', password: 'x' })).toEqual({
      email: 'a@b.co',
      password: 'x',
    });
  });
});

describe('publicUserSchema', () => {
  it('drops fields that are not part of the contract (password hash)', () => {
    const user = publicUserSchema.parse({
      id: '0193a4f0-0000-7000-8000-000000000000',
      email: 'a@b.co',
      displayName: 'Kadek',
      role: 'learner',
      createdAt: '2026-12-08T00:00:00.000Z',
      passwordHash: '$argon2id$...',
    });
    expect(user).not.toHaveProperty('passwordHash');
  });
});
