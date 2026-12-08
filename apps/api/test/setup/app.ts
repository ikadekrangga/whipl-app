import { inject } from 'vitest';

import type { Env } from '../../src/infra/config/env.schema.js';
import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { testEnv } from '../../src/test/env.fixture.js';
import { createTestApp as createAppWithTestRoutes, type TestApp } from '../../src/test/test-app.js';

export interface IntegrationApp extends TestApp {
  prisma: PrismaService;
  /** The environment the app runs with (e.g. to start a worker against the same services). */
  env: Env;
}

/** The full Nest app (production factory) connected to the integration database and Redis. */
export async function createTestApp(overrides: Partial<Env> = {}): Promise<IntegrationApp> {
  const env: Env = {
    ...testEnv,
    DATABASE_URL: inject('databaseUrl'),
    REDIS_URL: inject('redisUrl'),
    ...overrides,
  };
  const t = await createAppWithTestRoutes(env);
  return { ...t, env, prisma: t.app.get(PrismaService) };
}
