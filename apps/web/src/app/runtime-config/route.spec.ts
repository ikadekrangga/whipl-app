// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { runtimeConfigSchema } from '../../lib/sentry';

async function get(extra: Record<string, string>) {
  vi.resetModules();
  const env = {
    NODE_ENV: 'test',
    APP_ORIGIN: 'http://web.test',
    API_INTERNAL_URL: 'http://api.test:4000',
    CDN_BASE_URL: 'http://cdn.test',
    PYODIDE_VERSION: '0.0.0',
    REVALIDATE_SECRET: 'test-only',
    SENTRY_DSN_WEB: '',
    ...extra,
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const { GET } = await import('./route');
  return GET();
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /runtime-config', () => {
  it('turns Sentry off when SENTRY_DSN_WEB is empty', async () => {
    const response = await get({});
    expect(runtimeConfigSchema.parse(await response.json())).toEqual({
      sentryDsn: null,
      environment: 'test',
    });
    expect(response.headers.get('cache-control')).toBe('public, max-age=300');
  });

  it('exposes only the public DSN and environment', async () => {
    const dsn = 'https://key@o1.ingest.sentry.io/1';
    const response = await get({ SENTRY_DSN_WEB: dsn });
    expect(await response.json()).toEqual({ sentryDsn: dsn, environment: 'test' });
  });
});
