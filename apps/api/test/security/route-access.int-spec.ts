import { Controller, Get, type INestApplicationContext } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { accessOf } from '../../src/common/guards/roles.guard.js';
import { SessionService } from '../../src/modules/auth/session/session.service.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

/** Every route handler of the app as `Controller.method`, without @Public() or @Roles(...). */
function routesWithoutAccessRule(app: INestApplicationContext): {
  checked: string[];
  missing: string[];
} {
  const discovery = app.get(DiscoveryService);
  const scanner = app.get(MetadataScanner);
  const reflector = app.get(Reflector);
  const checked: string[] = [];
  const missing: string[] = [];
  for (const { metatype } of discovery.getControllers()) {
    if (typeof metatype !== 'function') continue;
    const prototype = metatype.prototype as Record<string, unknown>;
    for (const name of scanner.getAllMethodNames(prototype)) {
      const handler = prototype[name];
      if (typeof handler !== 'function') continue;
      if (Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue; // not a route
      const route = `${metatype.name}.${name}`;
      checked.push(route);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-function-type -- Nest's own type
      const { isPublic, roles } = accessOf(reflector, [handler as Function, metatype]);
      if (!isPublic && (roles === undefined || roles.length === 0)) missing.push(route);
    }
  }
  return { checked, missing };
}

describe('route access (SECURITY_GUIDELINES.md §5: default deny)', () => {
  let t: IntegrationApp;
  let sessions: SessionService;

  beforeAll(async () => {
    // development also mounts the OpenAPI controller, so every controller is scanned.
    t = await createTestApp({ NODE_ENV: 'development' });
    sessions = t.app.get(SessionService);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('every route of the app has @Public() or @Roles(...)', () => {
    const { checked, missing } = routesWithoutAccessRule(t.app);
    expect(checked).toEqual(
      expect.arrayContaining([
        'HealthController.live',
        'AuthController.me',
        'PasswordResetController.forgot',
        'OpenApiController.get',
      ]),
    );
    expect(missing).toEqual([]);
  });

  it('the scan catches a route without an access decorator (negative control)', async () => {
    @Controller('unguarded')
    class UnguardedController {
      @Get()
      list(): string[] {
        return [];
      }
    }
    const moduleRef = await Test.createTestingModule({
      imports: [DiscoveryModule],
      controllers: [UnguardedController],
    }).compile();
    expect(routesWithoutAccessRule(moduleRef).missing).toEqual(['UnguardedController.list']);
    await moduleRef.close();
  });

  describe("@Roles('admin') (US-13 AC1, API part)", () => {
    const get = async (path: string, role?: 'learner' | 'author' | 'admin') => {
      const req = request(t.app.getHttpServer()).get(`/api/v1/__test/${path}`);
      if (role === undefined) return req;
      const { sid } = await sessions.create({
        userId: '0193a4f0-0000-7000-8000-0000000000a1',
        role,
      });
      return req.set('Cookie', `whipl_sid=${sid}`);
    };

    it('without a session → 401 unauthenticated', async () => {
      const res = await get('admin');
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ code: 'unauthenticated' });
    });

    it('learner and author → 403 forbidden; admin → 200', async () => {
      for (const role of ['learner', 'author'] as const) {
        const res = await get('admin', role);
        expect(res.status).toBe(403);
        expect(res.body).toMatchObject({ code: 'forbidden' });
      }
      expect((await get('admin', 'admin')).status).toBe(200);
    });

    it("roles are hierarchical: @Roles('author') admits author and admin, not learner", async () => {
      expect((await get('author', 'learner')).status).toBe(403);
      expect((await get('author', 'author')).status).toBe(200);
      expect((await get('author', 'admin')).status).toBe(200);
    });
  });

  describe('audit_logs is append-only for whipl_app (DATABASE_DESIGN.md §3.10)', () => {
    beforeAll(async () => {
      await t.prisma.auditLog.create({
        data: { action: 'test.seed', entityType: 'test', metadata: {} },
      });
    });

    it('INSERT and SELECT work', async () => {
      expect(await t.prisma.auditLog.count({ where: { action: 'test.seed' } })).toBe(1);
    });

    it('UPDATE, DELETE and TRUNCATE are refused with a permission error', async () => {
      await expect(t.prisma.$executeRaw`UPDATE audit_logs SET action = 'x'`).rejects.toThrow(
        /permission denied/i,
      );
      await expect(t.prisma.$executeRaw`DELETE FROM audit_logs`).rejects.toThrow(
        /permission denied/i,
      );
      await expect(t.prisma.$executeRaw`TRUNCATE audit_logs`).rejects.toThrow(/permission denied/i);
      expect(await t.prisma.auditLog.count({ where: { action: 'test.seed' } })).toBe(1);
    });
  });
});
