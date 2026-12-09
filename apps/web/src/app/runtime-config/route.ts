import { getEnv } from '../../lib/env';
import type { RuntimeConfig } from '../../lib/sentry';

// Browser settings read at request time, so the same build runs in every environment.
// Only public values: the Sentry DSN is designed to be visible to browsers.
export const dynamic = 'force-dynamic';

export function GET(): Response {
  const env = getEnv();
  const body: RuntimeConfig = { sentryDsn: env.SENTRY_DSN_WEB ?? null, environment: env.NODE_ENV };
  return Response.json(body, { headers: { 'cache-control': 'public, max-age=300' } });
}
