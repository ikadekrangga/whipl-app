import { createHash, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

import { verify } from '@node-rs/argon2';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';

import { hashPassword } from '../../common/security/password-hash.js';
import { ENV } from '../../infra/config/config.module.js';
import type { Env } from '../../infra/config/env.schema.js';

/** Injection token for the HIBP lookup, so tests can replace the network call. */
export const PWNED_CHECK = Symbol('PWNED_CHECK');
export type PwnedCheck = (password: string) => Promise<boolean>;

const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const HIBP_TIMEOUT_MS = 3_000;

/**
 * HIBP Pwned Passwords with k-anonymity: only the first 5 hex characters of the SHA-1
 * leave the server (SECURITY_GUIDELINES.md §2). Throws when HIBP cannot be reached.
 * SHA-1 is dictated by the HIBP range API and is only a lookup key: it is never stored.
 * Stored passwords use Argon2id (password-hash.ts).
 */
export async function isPwnedPassword(
  password: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const digest = createHash('sha1').update(password).digest('hex').toUpperCase();
  const response = await fetchImpl(`${HIBP_RANGE_URL}${digest.slice(0, 5)}`, {
    headers: { 'Add-Padding': 'true', 'User-Agent': 'whipl-api' },
    signal: AbortSignal.timeout(HIBP_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HIBP responded ${response.status}`);
  const suffix = digest.slice(5);
  return (await response.text()).split('\n').some((line) => {
    const [hashSuffix, count] = line.trim().split(':');
    return hashSuffix === suffix && Number(count) > 0;
  });
}

/** The bundled list (packages/shared/src/data/common-passwords.txt), lowercased. */
export async function loadCommonPasswords(): Promise<ReadonlySet<string>> {
  const path = createRequire(import.meta.url).resolve('@whipl/shared/data/common-passwords.txt');
  const lines = (await readFile(path, 'utf8')).split('\n');
  return new Set(
    lines.filter((line) => line !== '' && !line.startsWith('#')).map((line) => line.toLowerCase()),
  );
}

/** Argon2id hashing, verification and the "too common" rule (SECURITY_GUIDELINES.md §2). */
@Injectable()
export class PasswordService implements OnModuleInit {
  private readonly logger = new Logger(PasswordService.name);
  private common: ReadonlySet<string> = new Set();
  /** Verified against when the email is unknown, so both cases cost one Argon2 run. */
  private dummyHash = '';

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(PWNED_CHECK) private readonly isPwned: PwnedCheck,
  ) {}

  async onModuleInit(): Promise<void> {
    [this.common, this.dummyHash] = await Promise.all([
      loadCommonPasswords(),
      hashPassword(randomBytes(32).toString('base64url')),
    ]);
  }

  hash(password: string): Promise<string> {
    return hashPassword(password);
  }

  /**
   * Constant-time check (library). With `hash` null (unknown email or no password) it still
   * runs Argon2 on a dummy hash and returns false, so timing does not reveal the account.
   */
  async verify(hash: string | null, password: string): Promise<boolean> {
    try {
      const matches = await verify(hash ?? this.dummyHash, password);
      return hash !== null && matches;
    } catch {
      return false; // malformed stored hash
    }
  }

  /** Why a new password is refused, or null if it is acceptable. */
  async weakness(password: string): Promise<string | null> {
    if (this.common.has(password.toLowerCase())) {
      return 'Password ini terlalu umum. Pilih password lain.';
    }
    if (!this.env.FEATURE_HIBP_CHECK) return null;
    try {
      if (await this.isPwned(password)) {
        return 'Password ini pernah bocor di internet. Pilih password lain.';
      }
    } catch (error) {
      // Fail open: HIBP being down must not block registration.
      this.logger.warn(
        `HIBP check skipped (${error instanceof Error ? error.name : 'unknown error'})`,
      );
    }
    return null;
  }
}
