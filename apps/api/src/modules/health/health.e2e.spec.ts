import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestApp } from '../../test/test-app.js';

describe('health endpoints', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('GET /api/v1/health/live returns 200 {"status":"ok"}', async () => {
    const res = await request(t.app.getHttpServer()).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /api/v1/health/ready returns 503 "degraded" when database and Redis are down', async () => {
    // testEnv points DATABASE_URL and REDIS_URL at a closed port (connection refused).
    const res = await request(t.app.getHttpServer()).get('/api/v1/health/ready');
    expect(res.status).toBe(503);
    expect(res.headers['content-type']).toMatch(/^application\/json/);
    expect(res.body).toEqual({ status: 'degraded', checks: { database: 'fail', redis: 'fail' } });
    expect(t.rawLogs()).toContain('readiness check failed: database');
    expect(t.rawLogs()).not.toContain('whipl_app:test');
  });
});
