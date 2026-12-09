import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';

/** MSW server for specs; any request without a handler fails the test. */
export const server = setupServer();

export function useMswServer(): void {
  beforeAll(() => {
    server.listen({ onUnhandledFrame: 'error' });
  });
  afterEach(() => {
    server.resetHandlers();
  });
  afterAll(() => {
    server.close();
  });
}

/** Matches an API path on any origin (jsdom's origin in specs). */
export function api(path: string): string {
  return `*/api/v1${path}`;
}

export function problem(status: number, code: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    {
      type: `https://whipl.app/errors/${code}`,
      title: code,
      status,
      code,
      requestId: 'req-1',
      ...extra,
    },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}
