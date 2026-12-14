// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { devPagesEnabled, EnvValidationError, parseWebEnv, webEnvShape } from './env';

const production = {
  NODE_ENV: 'production',
  APP_ORIGIN: 'https://whipl.test',
  API_INTERNAL_URL: 'http://api:4000',
  CDN_BASE_URL: 'https://cdn.whipl.test',
  PYODIDE_VERSION: '314.0.8',
  REVALIDATE_SECRET: 'r'.repeat(32),
};

function errorOf(raw: Record<string, string | undefined>): string {
  try {
    parseWebEnv(raw);
  } catch (error) {
    expect(error).toBeInstanceOf(EnvValidationError);
    return (error as Error).message;
  }
  throw new Error('expected parseWebEnv to throw');
}

describe('parseWebEnv', () => {
  it('accepts a complete environment', () => {
    const env = parseWebEnv(production);
    expect(env.CDN_BASE_URL).toBe('https://cdn.whipl.test');
    expect(env.CSP_REPORT_ONLY).toBe(false);
  });

  it('rejects a short REVALIDATE_SECRET in production and names the variable', () => {
    const message = errorOf({ ...production, REVALIDATE_SECRET: 'leaky-value' });
    expect(message).toContain('REVALIDATE_SECRET');
    expect(message).toContain('at least 32 characters');
    expect(message).not.toContain('leaky-value');
  });

  it('validates URLs and the Pyodide version', () => {
    expect(errorOf({ ...production, CDN_BASE_URL: 'ftp://cdn' })).toContain('CDN_BASE_URL');
    expect(errorOf({ ...production, PYODIDE_VERSION: 'latest' })).toContain('PYODIDE_VERSION');
  });

  it('serves the dev pages in production only when the flag is set', () => {
    expect(devPagesEnabled(parseWebEnv(production))).toBe(false);
    expect(devPagesEnabled(parseWebEnv({ ...production, FEATURE_DEV_PAGES: 'true' }))).toBe(true);
    expect(devPagesEnabled(parseWebEnv({ ...production, NODE_ENV: 'development' }))).toBe(true);
  });

  it('uses the secret default only in development', () => {
    const { REVALIDATE_SECRET: _omitted, ...rest } = production;
    expect(parseWebEnv({ ...rest, NODE_ENV: 'development' }).REVALIDATE_SECRET).not.toBe('');
    expect(errorOf(rest)).toContain('REVALIDATE_SECRET');
  });
});

describe('.env.example', () => {
  const file = fileURLToPath(new URL('../../../../.env.example', import.meta.url));
  const keys = readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((line) => /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1])
    .filter((key): key is string => key !== undefined);

  it('documents every variable of the web schema', () => {
    const missing = Object.keys(webEnvShape).filter((key) => !keys.includes(key));
    expect(missing).toEqual([]);
  });
});
