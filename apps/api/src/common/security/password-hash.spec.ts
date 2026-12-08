import { verify } from '@node-rs/argon2';
import { describe, expect, it } from 'vitest';

import { hashPassword } from './password-hash.js';

describe('hashPassword', () => {
  it('produces an Argon2id PHC string with the OWASP parameters that verifies', async () => {
    const phc = await hashPassword('minimal10karakter');
    expect(phc).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    await expect(verify(phc, 'minimal10karakter')).resolves.toBe(true);
    await expect(verify(phc, 'salah-password')).resolves.toBe(false);
  });
});
