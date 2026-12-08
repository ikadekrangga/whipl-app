import { EventEmitter } from 'node:events';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { createTestApp, SLOW_ROUTE_MS, type TestApp } from '../../test/test-app.js';
import { installGracefulShutdown } from './graceful-shutdown.js';

describe('graceful shutdown', () => {
  let t: TestApp | undefined;

  afterEach(async () => {
    await t?.app.close().catch(() => undefined);
    t = undefined;
  });

  async function listen(): Promise<{
    url: string;
    signals: EventEmitter;
    exited: Promise<number>;
  }> {
    t = await createTestApp();
    await t.app.listen(0, '127.0.0.1');
    const { port } = t.app.getHttpServer().address() as AddressInfo;
    const signals = new EventEmitter();
    let resolveExit: (code: number) => void = () => undefined;
    const exited = new Promise<number>((resolve) => {
      resolveExit = resolve;
    });
    installGracefulShutdown(t.app, t.logger, {
      source: signals,
      exit: resolveExit,
      timeoutMs: 10_000,
    });
    return { url: `http://127.0.0.1:${port}`, signals, exited };
  }

  it(
    'SIGTERM during a 2 s request: the request completes with 200 before the process exits',
    async () => {
      const { url, signals, exited } = await listen();

      const requestStarted = performance.now();
      const slow = fetch(`${url}/api/v1/__test/slow`).then(async (res) => ({
        status: res.status,
        body: (await res.json()) as unknown,
      }));
      await new Promise((resolve) => setTimeout(resolve, 200));
      signals.emit('SIGTERM', 'SIGTERM');

      // Exit waits for the in-flight request: not before the slow route has finished.
      // (Client and server share this process, so the client may read the response only
      // after the exit callback ran; the order of those two events is not asserted.)
      expect(await exited).toBe(0);
      expect(performance.now() - requestStarted).toBeGreaterThanOrEqual(SLOW_ROUTE_MS - 5);
      await expect(slow).resolves.toEqual({ status: 200, body: { ok: true } });

      // The server no longer accepts new connections.
      await expect(fetch(`${url}/api/v1/health/live`)).rejects.toThrow();
    },
    SLOW_ROUTE_MS + 5_000,
  );

  it(
    'exits with code 1 when closing exceeds the timeout',
    async () => {
      const testApp = await createTestApp();
      t = testApp;
      await testApp.app.listen(0, '127.0.0.1');
      const { port } = testApp.app.getHttpServer().address() as AddressInfo;
      const signals = new EventEmitter();
      const exited = new Promise<number>((resolve) => {
        installGracefulShutdown(testApp.app, testApp.logger, {
          source: signals,
          exit: resolve,
          timeoutMs: 100,
        });
      });
      const slow = fetch(`http://127.0.0.1:${port}/api/v1/__test/slow`).catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 100));
      signals.emit('SIGTERM', 'SIGTERM');
      expect(await exited).toBe(1);
      await slow;
    },
    SLOW_ROUTE_MS + 5_000,
  );
});
