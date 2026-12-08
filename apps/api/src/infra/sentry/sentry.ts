import type { Env } from '../config/env.schema.js';

export type ErrorReporter = (error: unknown, context: { requestId: string }) => void;

const noop: ErrorReporter = () => undefined;

/**
 * Sentry for the API, only when SENTRY_DSN_API is set. Loaded lazily so tests and local
 * development do not load the SDK. No PII: request data and user ids are not sent.
 */
export async function createErrorReporter(env: Env): Promise<ErrorReporter> {
  if (!env.SENTRY_DSN_API) return noop;
  const Sentry = await import('@sentry/node');
  Sentry.init({
    dsn: env.SENTRY_DSN_API,
    environment: env.NODE_ENV,
    release: env.APP_VERSION,
    tracesSampleRate: 0,
    // Errors only: no user info, headers, cookies, bodies, query params or local variables,
    // which could contain passwords, tokens or snippet content (SECURITY_GUIDELINES.md §12).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
  });
  return (error, { requestId }) => {
    Sentry.captureException(error, { tags: { requestId } });
  };
}
