import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type IntegrationApp } from '../setup/app.js';

describe('GET /api/v1/health/ready with a real database and Redis', () => {
  let t: IntegrationApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('returns 200 with the database and Redis checks ok', async () => {
    const res = await request(t.app.getHttpServer()).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
  });
});
