import { type UserRole, uuidv7 } from '@whipl/shared';
import request from 'supertest';

import { SessionService } from '../../src/modules/auth/session/session.service.js';
import type { IntegrationApp } from './app.js';

/** A logged-in browser: session cookie and its CSRF token. */
export interface Login {
  userId: string;
  sid: string;
  csrf: string;
}

/** HTTP helpers for the /admin endpoints, as a user of the given role. */
export function cmsClient(t: IntegrationApp) {
  const http = () => request(t.app.getHttpServer());

  async function login(role: UserRole): Promise<Login> {
    const userId = uuidv7();
    await t.prisma.user.create({
      data: { id: userId, email: `${role}-${userId}@whipl.test`, displayName: role, role },
    });
    const { sid } = await t.app.get(SessionService).create({ userId, role });
    const res = await http().get('/api/v1/auth/csrf').set('Cookie', `whipl_sid=${sid}`);
    return { userId, sid, csrf: (res.body as { csrfToken: string }).csrfToken };
  }

  const get = (as: Login, path: string) =>
    http().get(`/api/v1${path}`).set('Cookie', `whipl_sid=${as.sid}`);

  /** A state-changing request with Origin and X-CSRF-Token, like the web app sends. */
  const write = (
    as: Login,
    method: 'post' | 'put' | 'patch' | 'delete',
    path: string,
    body?: object,
    csrf: string = as.csrf,
  ) => {
    const req = http()
      [method](`/api/v1${path}`)
      .set({ Cookie: `whipl_sid=${as.sid}`, Origin: t.env.APP_ORIGIN, 'X-CSRF-Token': csrf });
    return body === undefined ? req : req.send(body);
  };

  return { http, login, get, write };
}
