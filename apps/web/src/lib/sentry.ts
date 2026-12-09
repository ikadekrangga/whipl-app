import { z } from 'zod';

// Sentry in the browser, only when SENTRY_DSN_WEB is set (empty = off, no error). The DSN is
// read at runtime from /runtime-config, so one build serves every environment and static pages
// stay static. The SDK is loaded lazily, only when enabled.

export const runtimeConfigSchema = z.object({
  sentryDsn: z.url().nullable(),
  environment: z.string(),
});
export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

export const RUNTIME_CONFIG_PATH = '/runtime-config';

type Reporter = (error: unknown) => void;

let reporter: Reporter | undefined;
let started: Promise<void> | undefined;

/** Sends an error to Sentry; a no-op while Sentry is off. */
export function reportError(error: unknown): void {
  reporter?.(error);
}

/** Drops query strings and fragments: reset-password links carry their token in the query. */
export function stripQuery(url: string): string {
  return url.split(/[?#]/, 1)[0] ?? '';
}

export async function initSentry(config: RuntimeConfig): Promise<void> {
  if (config.sentryDsn === null || reporter !== undefined) return;
  const Sentry = await import('@sentry/browser');
  Sentry.init({
    dsn: config.sentryDsn,
    environment: config.environment,
    // Errors only: no tracing, replay, user info or breadcrumbs (console lines and request
    // URLs could hold tokens or snippet code; SECURITY_GUIDELINES.md §12).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    beforeSend(event) {
      if (event.request !== undefined) {
        event.request =
          event.request.url === undefined ? {} : { url: stripQuery(event.request.url) };
      }
      delete event.user;
      return event;
    },
  });
  reporter = (error) => {
    Sentry.captureException(error);
  };
}

/** Fetches the runtime config and starts Sentry once. Never throws: monitoring is optional. */
export function startErrorReporting(): Promise<void> {
  started ??= (async () => {
    try {
      const url = new URL(RUNTIME_CONFIG_PATH, window.location.origin);
      const response = await fetch(url, { headers: { accept: 'application/json' } });
      if (!response.ok) return;
      await initSentry(runtimeConfigSchema.parse(await response.json()));
    } catch {
      // Monitoring must never break the page.
    }
  })();
  return started;
}
