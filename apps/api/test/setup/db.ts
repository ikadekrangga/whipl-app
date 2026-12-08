// Vitest globalSetup for the integration project: one PostgreSQL and one Redis for the run.
//   - CI: TEST_DATABASE_URL (whipl_app), TEST_DATABASE_MIGRATION_URL (whipl_migrator) and
//     TEST_REDIS_URL point at service containers; the workflow already ran roles.sql.
//   - Locally: Testcontainers PostgreSQL (with roles.sql) and Redis.
// Then `prisma migrate deploy` runs as the migrator, and the URLs are provided to tests.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    migrationUrl: string;
    redisUrl: string;
  }
}

/** Same images as infra/compose/compose.dev.yml. */
const REDIS_IMAGE =
  'redis:7.4.12-alpine3.22@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe';
const POSTGRES_IMAGE =
  'postgres:17.12-alpine3.24@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73';
const PASSWORD = 'whipl_test';
const apiRoot = fileURLToPath(new URL('../../', import.meta.url));
const prismaCli = fileURLToPath(
  new URL('../../node_modules/prisma/build/index.js', import.meta.url),
);
const execFileAsync = promisify(execFile);

/** Runs the Prisma CLI against the database at `migrationUrl` (see prisma.config.ts). */
export function runPrisma(
  args: string[],
  migrationUrl: string,
): Promise<{ stdout: string; stderr: string }> {
  return execFileAsync(process.execPath, [prismaCli, ...args], {
    cwd: apiRoot,
    env: { ...process.env, DATABASE_MIGRATION_URL: migrationUrl },
  });
}

async function startContainer(): Promise<{
  container: StartedPostgreSqlContainer;
  databaseUrl: string;
  migrationUrl: string;
}> {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE)
    .withDatabase('whipl')
    .withCopyFilesToContainer([
      { source: `${apiRoot}prisma/sql/roles.sql`, target: '/whipl/roles.sql' },
    ])
    .start();
  // prettier-ignore
  const roles = await container.exec([
    'psql', '-v', 'ON_ERROR_STOP=1', '-U', container.getUsername(), '-d', 'whipl',
    '-v', `migrator_password=${PASSWORD}`, '-v', `app_password=${PASSWORD}`,
    '-v', `readonly_password=${PASSWORD}`, '-f', '/whipl/roles.sql',
  ]);
  if (roles.exitCode !== 0) throw new Error(`roles.sql failed: ${roles.output}`);
  const base = `${container.getHost()}:${container.getPort()}/whipl`;
  return {
    container,
    databaseUrl: `postgresql://whipl_app:${PASSWORD}@${base}`,
    migrationUrl: `postgresql://whipl_migrator:${PASSWORD}@${base}`,
  };
}

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const fromEnv = {
    databaseUrl: process.env['TEST_DATABASE_URL'],
    migrationUrl: process.env['TEST_DATABASE_MIGRATION_URL'],
    redisUrl: process.env['TEST_REDIS_URL'],
  };
  const [db, redis] = await Promise.all([
    fromEnv.databaseUrl && fromEnv.migrationUrl
      ? {
          container: undefined,
          databaseUrl: fromEnv.databaseUrl,
          migrationUrl: fromEnv.migrationUrl,
        }
      : startContainer(),
    fromEnv.redisUrl
      ? { container: undefined, redisUrl: fromEnv.redisUrl }
      : new RedisContainer(REDIS_IMAGE).start().then((container: StartedRedisContainer) => ({
          container,
          redisUrl: container.getConnectionUrl(),
        })),
  ]);

  await runPrisma(['migrate', 'deploy'], db.migrationUrl);
  project.provide('databaseUrl', db.databaseUrl);
  project.provide('migrationUrl', db.migrationUrl);
  project.provide('redisUrl', redis.redisUrl);

  return async () => {
    await Promise.all([db.container?.stop(), redis.container?.stop()]);
  };
}
