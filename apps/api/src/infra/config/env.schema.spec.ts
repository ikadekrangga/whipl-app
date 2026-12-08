import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { rawTestEnv } from '../../test/env.fixture.js';
import { apiEnvShape, EnvValidationError, parseEnv } from './env.schema.js';

const production = { ...rawTestEnv, NODE_ENV: 'production' };

function errorOf(raw: Record<string, string | undefined>): string {
  try {
    parseEnv(raw);
  } catch (error) {
    expect(error).toBeInstanceOf(EnvValidationError);
    return (error as Error).message;
  }
  throw new Error('expected parseEnv to throw');
}

describe('parseEnv', () => {
  it('accepts a complete environment', () => {
    const env = parseEnv(production);
    expect(env.NODE_ENV).toBe('production');
    expect(env.PORT).toBe(4000);
    expect(env.FEATURE_HIBP_CHECK).toBe(false);
    expect(env.TRUSTED_PROXY_CIDRS).toEqual([]);
  });

  it('rejects a short SESSION_SECRET in production and names the variable', () => {
    const message = errorOf({ ...production, SESSION_SECRET: 'too-short' });
    expect(message).toContain('SESSION_SECRET');
    expect(message).toContain('at least 32 characters');
    expect(message).not.toContain('too-short');
  });

  it('names a missing DATABASE_URL', () => {
    const { DATABASE_URL: _omitted, ...rest } = production;
    expect(errorOf(rest)).toContain('DATABASE_URL');
  });

  it('validates URLs and their protocol', () => {
    expect(errorOf({ ...production, DATABASE_URL: 'mysql://x' })).toContain('DATABASE_URL');
    expect(errorOf({ ...production, APP_ORIGIN: 'https://whipl.test/app' })).toContain(
      'APP_ORIGIN',
    );
    expect(errorOf({ ...production, REDIS_URL: 'not a url' })).toContain('REDIS_URL');
  });

  it('uses secret defaults only in development', () => {
    const {
      SESSION_SECRET: _s,
      CSRF_SECRET: _c,
      REVALIDATE_SECRET: _r,
      ...withoutSecrets
    } = rawTestEnv;
    expect(parseEnv({ ...withoutSecrets, NODE_ENV: 'development' }).SESSION_SECRET).toMatch(
      /^development-only-/,
    );
    expect(errorOf({ ...withoutSecrets, NODE_ENV: 'test' })).toContain('SESSION_SECRET');
    expect(errorOf({ ...withoutSecrets, NODE_ENV: 'production' })).toContain('CSRF_SECRET');
  });

  it('treats empty strings as unset', () => {
    expect(errorOf({ ...production, DATABASE_URL: '' })).toContain('DATABASE_URL');
  });

  it('requires MAIL_API_KEY for API mail providers', () => {
    expect(errorOf({ ...production, MAIL_PROVIDER: 'resend' })).toContain('MAIL_API_KEY');
  });

  it('requires SMTP_URL for smtp and refuses ses until it is implemented', () => {
    const { SMTP_URL: _smtp, ...withoutSmtp } = production;
    expect(errorOf({ ...withoutSmtp, MAIL_PROVIDER: 'smtp' })).toContain('SMTP_URL');
    expect(errorOf({ ...production, MAIL_PROVIDER: 'ses', MAIL_API_KEY: 'k' })).toContain(
      'ses is not supported yet',
    );
    expect(errorOf({ ...production, SMTP_URL: 'http://mail' })).toContain('SMTP_URL');
  });

  it('parses feature flags and proxy CIDRs', () => {
    const env = parseEnv({
      ...production,
      FEATURE_TELEMETRY: 'true',
      TRUSTED_PROXY_CIDRS: '172.16.0.0/12, 10.0.0.0/8',
    });
    expect(env.FEATURE_TELEMETRY).toBe(true);
    expect(env.TRUSTED_PROXY_CIDRS).toEqual(['172.16.0.0/12', '10.0.0.0/8']);
    expect(errorOf({ ...production, TRUSTED_PROXY_CIDRS: 'everyone' })).toContain(
      'TRUSTED_PROXY_CIDRS',
    );
  });
});

describe('.env.example', () => {
  const file = fileURLToPath(new URL('../../../../../.env.example', import.meta.url));
  const keys = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((line) => /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1])
    .filter((key): key is string => key !== undefined);

  it('documents every variable of the API schema', () => {
    const missing = Object.keys(apiEnvShape).filter((key) => !keys.includes(key));
    expect(missing).toEqual([]);
  });
});
