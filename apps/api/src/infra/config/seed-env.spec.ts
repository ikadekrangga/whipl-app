import { describe, expect, it } from 'vitest';

import { EnvValidationError } from './env.schema.js';
import { parseSeedEnv } from './seed-env.js';

const DATABASE_URL = 'postgresql://whipl_app:secret@db.test:5432/whipl';

describe('parseSeedEnv', () => {
  it('requires SEED_DEFAULT_PASSWORD outside production, without echoing values', () => {
    expect(() => parseSeedEnv({ NODE_ENV: 'development', DATABASE_URL })).toThrow(
      /SEED_DEFAULT_PASSWORD: is required/,
    );
    try {
      parseSeedEnv({ NODE_ENV: 'test', DATABASE_URL, SEED_DEFAULT_PASSWORD: 'short' });
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as Error).message).toContain('at least 10 characters');
      expect((error as Error).message).not.toContain('short');
      expect((error as Error).message).not.toContain('secret');
    }
  });

  it('does not need a password in production', () => {
    expect(
      parseSeedEnv({ NODE_ENV: 'production', DATABASE_URL, SEED_DEFAULT_PASSWORD: '' }),
    ).toEqual({ NODE_ENV: 'production', DATABASE_URL });
  });
});
