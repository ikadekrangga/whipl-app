import { createHash } from 'node:crypto';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { hashPassword } from '../../common/security/password-hash.js';
import { parseEnv } from '../../infra/config/env.schema.js';
import { rawTestEnv } from '../../test/env.fixture.js';
import { isPwnedPassword, loadCommonPasswords, PasswordService } from './password.service.js';

const sha1 = (value: string) => createHash('sha1').update(value).digest('hex').toUpperCase();

describe('isPwnedPassword (HIBP k-anonymity)', () => {
  const password = 'kopi-susu-gula-aren';
  const digest = sha1(password);

  function fakeFetch(body: string, status = 200) {
    return vi.fn<typeof fetch>(() => Promise.resolve(new Response(body, { status })));
  }

  it('sends only the first 5 hex characters of the SHA-1, with padding', async () => {
    const fetchImpl = fakeFetch('');
    await isPwnedPassword(password, fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`);
    expect(String(url)).not.toContain(digest.slice(5));
    expect(new Headers(init?.headers).get('Add-Padding')).toBe('true');
  });

  it('is true when the suffix is listed with a count above 0', async () => {
    const body = `0000000000000000000000000000000000A:3\r\n${digest.slice(5)}:42\r\n`;
    expect(await isPwnedPassword(password, fakeFetch(body))).toBe(true);
  });

  it('is false for padding entries (count 0) and unlisted suffixes', async () => {
    expect(await isPwnedPassword(password, fakeFetch(`${digest.slice(5)}:0\r\n`))).toBe(false);
    expect(await isPwnedPassword(password, fakeFetch('ABC:1\r\n'))).toBe(false);
  });

  it('throws when HIBP answers with an error status', async () => {
    await expect(isPwnedPassword(password, fakeFetch('', 503))).rejects.toThrow('503');
  });
});

describe('loadCommonPasswords', () => {
  it('loads the bundled list of 10,000 passwords without the header comments', async () => {
    const list = await loadCommonPasswords();
    expect(list.size).toBeGreaterThanOrEqual(10_000);
    expect(list.has('123456')).toBe(true);
    expect([...list].some((entry) => entry.startsWith('#'))).toBe(false);
  });
});

describe('PasswordService', () => {
  const service = (hibp: boolean, isPwned = vi.fn(() => Promise.resolve(false))) => {
    const env = parseEnv({ ...rawTestEnv, FEATURE_HIBP_CHECK: String(hibp) });
    return { passwords: new PasswordService(env, isPwned), isPwned };
  };

  let passwords: PasswordService;
  let isPwned: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    ({ passwords, isPwned } = service(false));
    await passwords.onModuleInit();
  });

  it('refuses a common password regardless of letter case', async () => {
    expect(await passwords.weakness('QWERTYUIOP')).toBe(
      'Password ini terlalu umum. Pilih password lain.',
    );
    expect(await passwords.weakness('kopi-susu-gula-aren')).toBeNull();
    expect(isPwned).not.toHaveBeenCalled(); // FEATURE_HIBP_CHECK=false
  });

  it('with FEATURE_HIBP_CHECK=true refuses a breached password', async () => {
    const s = service(
      true,
      vi.fn(() => Promise.resolve(true)),
    );
    await s.passwords.onModuleInit();
    expect(await s.passwords.weakness('kopi-susu-gula-aren')).toBe(
      'Password ini pernah bocor di internet. Pilih password lain.',
    );
  });

  it('fails open when HIBP cannot be reached', async () => {
    const s = service(
      true,
      vi.fn(() => Promise.reject(new TypeError('fetch failed'))),
    );
    await s.passwords.onModuleInit();
    expect(await s.passwords.weakness('kopi-susu-gula-aren')).toBeNull();
  });

  it('verifies a hash, and returns false (after a dummy verification) without one', async () => {
    const hash = await hashPassword('kopi-susu-gula-aren');
    expect(await passwords.verify(hash, 'kopi-susu-gula-aren')).toBe(true);
    expect(await passwords.verify(hash, 'salah')).toBe(false);
    expect(await passwords.verify(null, 'kopi-susu-gula-aren')).toBe(false);
    expect(await passwords.verify('not-a-phc-string', 'x')).toBe(false);
  });
});
