import { inject } from 'vitest';

import { PrismaService } from '../../src/infra/prisma/prisma.service.js';
import { testEnv } from '../../src/test/env.fixture.js';
import { createTestApp as createAppWithTestRoutes, type TestApp } from '../../src/test/test-app.js';

export interface IntegrationApp extends TestApp {
  prisma: PrismaService;
}

/** The full Nest app (production factory) connected to the integration database. */
export async function createTestApp(): Promise<IntegrationApp> {
  const t = await createAppWithTestRoutes({ ...testEnv, DATABASE_URL: inject('databaseUrl') });
  return { ...t, prisma: t.app.get(PrismaService) };
}
