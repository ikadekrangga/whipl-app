import type { ErrorEvent } from '@sentry/browser';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server, useMswServer } from '../test/msw';

const sdk = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }));
vi.mock('@sentry/browser', () => sdk);

useMswServer();

// The module keeps its state (started, reporter): load a fresh copy per test.
async function load() {
  vi.resetModules();
  return import('./sentry');
}

beforeEach(() => {
  sdk.init.mockReset();
  sdk.captureException.mockReset();
});

const DSN = 'https://key@o1.ingest.sentry.io/1';

describe('sentry', () => {
  it('stays off without a DSN, and reportError is a no-op', async () => {
    const sentry = await load();
    await sentry.initSentry({ sentryDsn: null, environment: 'test' });
    sentry.reportError(new Error('x'));
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
  });

  it('starts without PII, tracing or breadcrumbs and reports errors', async () => {
    const sentry = await load();
    await sentry.initSentry({ sentryDsn: DSN, environment: 'production' });
    await sentry.initSentry({ sentryDsn: DSN, environment: 'production' });

    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: DSN,
        environment: 'production',
        dataCollection: expect.objectContaining({ userInfo: false, urlQueryParams: false }),
        tracesSampleRate: 0,
        maxBreadcrumbs: 0,
      }),
    );
    const error = new Error('boom');
    sentry.reportError(error);
    expect(sdk.captureException).toHaveBeenCalledWith(error);
  });

  it('strips query strings, headers, cookies and the user from events', async () => {
    const sentry = await load();
    await sentry.initSentry({ sentryDsn: DSN, environment: 'production' });
    const options = sdk.init.mock.calls[0]?.[0] as {
      beforeSend: (event: ErrorEvent) => ErrorEvent;
    };

    const event = options.beforeSend({
      type: undefined,
      user: { email: 'a@b.example' },
      request: {
        url: 'https://whipl.localhost/reset-password?token=secret#x',
        headers: { cookie: 'whipl_sid=1' },
        cookies: { whipl_sid: '1' },
        query_string: 'token=secret',
      },
    });

    expect(event.request).toEqual({ url: 'https://whipl.localhost/reset-password' });
    expect(event.user).toBeUndefined();
    expect(options.beforeSend({ type: undefined, request: {} }).request).toEqual({});
  });

  it('reads the DSN from /runtime-config once', async () => {
    const config = vi.fn(() => HttpResponse.json({ sentryDsn: DSN, environment: 'production' }));
    server.use(http.get('*/runtime-config', config));
    const sentry = await load();

    await Promise.all([sentry.startErrorReporting(), sentry.startErrorReporting()]);

    expect(config).toHaveBeenCalledTimes(1);
    expect(sdk.init).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an error status', () => new HttpResponse(null, { status: 500 })],
    ['a malformed config', () => HttpResponse.json({ sentryDsn: 'not a url' })],
    ['a network failure', () => HttpResponse.error()],
  ])('never throws on %s', async (_name, resolver) => {
    server.use(http.get('*/runtime-config', resolver));
    const sentry = await load();

    await expect(sentry.startErrorReporting()).resolves.toBeUndefined();
    expect(sdk.init).not.toHaveBeenCalled();
  });
});
