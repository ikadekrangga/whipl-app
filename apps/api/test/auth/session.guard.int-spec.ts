import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SessionService } from '../../src/modules/auth/session/session.service.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

const USER = { userId: '0193a1b2-0000-7000-8000-000000000003', role: 'admin' as const };

describe('SessionGuard', () => {
  let t: IntegrationApp;
  let sessions: SessionService;

  beforeAll(async () => {
    t = await createTestApp();
    sessions = t.app.get(SessionService);
  });

  afterAll(async () => {
    await t.app.close();
  });

  const get = (cookie?: string) => {
    const req = request(t.app.getHttpServer()).get('/api/v1/__test/session');
    return cookie === undefined ? req : req.set('Cookie', cookie);
  };

  it('puts {userId, role} on request.session for a valid cookie', async () => {
    const { sid } = await sessions.create(USER);
    const res = await get(`other=1; whipl_sid=${sid}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sid, ...USER });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('is anonymous without a cookie', async () => {
    const res = await get();
    expect(res.body).toEqual({ sid: null, userId: null, role: null });
  });

  it('is anonymous and clears the cookie for an unknown or revoked session', async () => {
    const { sid } = await sessions.create(USER);
    await sessions.revoke(sid);
    const res = await get(`whipl_sid=${sid}`);
    expect(res.body).toEqual({ sid: null, userId: null, role: null });
    expect(res.headers['set-cookie']).toEqual([
      'whipl_sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0',
    ]);
  });

  it('reads only the __Host- cookie in production', async () => {
    const prod = await createTestApp({ NODE_ENV: 'production', LOG_LEVEL: 'silent' });
    try {
      const { sid } = await prod.app.get(SessionService).create(USER);
      const server = prod.app.getHttpServer();
      const plain = await request(server)
        .get('/api/v1/__test/session')
        .set('Cookie', `whipl_sid=${sid}`);
      expect(plain.body).toMatchObject({ userId: null });
      const host = await request(server)
        .get('/api/v1/__test/session')
        .set('Cookie', `__Host-whipl_sid=${sid}`);
      expect(host.body).toMatchObject(USER);
    } finally {
      await prod.app.close();
    }
  });
});
