import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp } from '../../test/test-app.js';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('request id, access log and metrics', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('reuses a safe X-Request-Id from Nginx', async () => {
    const id = 'a3f1c2d4e5f60718293a4b5c6d7e8f90';
    const res = await request(t.app.getHttpServer())
      .get('/api/v1/health/live')
      .set('X-Request-Id', id);
    expect(res.headers['x-request-id']).toBe(id);
  });

  it('generates a UUID v7 when the header is missing or unsafe', async () => {
    const missing = await request(t.app.getHttpServer()).get('/api/v1/health/live');
    expect(missing.headers['x-request-id']).toMatch(UUID_V7);

    const unsafe = await request(t.app.getHttpServer())
      .get('/api/v1/health/live')
      .set('X-Request-Id', 'abc"} injected {"level":"fatal');
    expect(unsafe.headers['x-request-id']).toMatch(UUID_V7);
  });

  it('writes one JSON access log line with the fields of SYSTEM_ARCHITECTURE.md §9.1', async () => {
    const res = await request(t.app.getHttpServer()).get('/api/v1/__test/items/42');
    const line = t
      .logs()
      .find(
        (entry) =>
          entry.msg === 'request completed' && entry.requestId === res.headers['x-request-id'],
      );
    expect(line).toMatchObject({
      level: 'info',
      service: 'api',
      env: 'test',
      version: 'dev',
      method: 'GET',
      route: '/api/v1/__test/items/:id',
      status: 200,
    });
    expect(typeof line?.durationMs).toBe('number');
    expect(typeof line?.time).toBe('string');
  });

  it('never logs passwords, tokens or cookies', async () => {
    await request(t.app.getHttpServer())
      .post('/api/v1/__test/echo')
      .set('Cookie', 'whipl_session=cookie-secret-value')
      .send({
        email: 'user@whipl.test',
        password: 'hunter2-plaintext',
        profile: { newPassword: 'nested-secret-1', security: { token: 'deep-secret-2' } },
      });
    const raw = t.rawLogs();
    expect(raw).toContain('test body received');
    expect(raw).toContain('user@whipl.test');
    expect(raw).not.toMatch(/hunter2-plaintext|nested-secret-1|deep-secret-2|cookie-secret-value/);
    expect(raw).toContain('[REDACTED]');
  });

  it('exposes http_request_duration_seconds by route template', async () => {
    await request(t.app.getHttpServer()).get('/api/v1/__test/items/12345');
    const res = await request(t.app.getHttpServer()).get('/api/v1/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/plain/);
    expect(res.text).toContain('# TYPE http_request_duration_seconds histogram');
    expect(res.text).toMatch(
      /http_request_duration_seconds_count\{method="GET",route="\/api\/v1\/__test\/items\/:id",status_code="200"\} \d+/,
    );
    expect(res.text).not.toContain('12345');
  });
});
