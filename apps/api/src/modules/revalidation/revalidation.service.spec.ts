import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { testEnv } from '../../test/env.fixture.js';
import { REVALIDATE_ATTEMPTS, RevalidationService } from './revalidation.service.js';

interface Received {
  secret: string | undefined;
  body: string;
}

/** A fake web server that answers with the given statuses in turn. */
async function fakeWeb(statuses: number[]): Promise<{ url: string; received: Received[] }> {
  const received: Received[] = [];
  server = createServer((req: IncomingMessage, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      received.push({ secret: req.headers['x-revalidate-secret'] as string | undefined, body });
      res.statusCode = statuses[received.length - 1] ?? 500;
      res.end();
    });
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, received };
}

let server: Server | undefined;

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
});

const REQUEST = { tags: ['catalog', 'series:erosi'], paths: ['/series'] };

describe('RevalidationService', () => {
  it('POSTs the tags with the shared secret', async () => {
    const web = await fakeWeb([200]);
    const service = new RevalidationService({ ...testEnv, WEB_INTERNAL_URL: web.url });
    await expect(service.send(REQUEST)).resolves.toBe(true);
    expect(web.received).toEqual([
      { secret: testEnv.REVALIDATE_SECRET, body: JSON.stringify(REQUEST) },
    ]);
  });

  it(`retries up to ${REVALIDATE_ATTEMPTS} times, then gives up`, async () => {
    const recovers = await fakeWeb([500, 503, 200]);
    const service = new RevalidationService({ ...testEnv, WEB_INTERNAL_URL: recovers.url });
    await expect(service.send(REQUEST)).resolves.toBe(true);
    expect(recovers.received).toHaveLength(3);

    await new Promise<void>((resolve) => server?.close(() => resolve()));
    const down = await fakeWeb([500, 500, 500, 200]);
    const failing = new RevalidationService({ ...testEnv, WEB_INTERNAL_URL: down.url });
    await expect(failing.send(REQUEST)).resolves.toBe(false);
    expect(down.received).toHaveLength(REVALIDATE_ATTEMPTS);
  });

  it('does nothing without WEB_INTERNAL_URL', async () => {
    const { WEB_INTERNAL_URL: _unset, ...env } = testEnv;
    await expect(new RevalidationService(env).send(REQUEST)).resolves.toBe(false);
  });
});
