// Vitest globalSetup for the integration project: one PostgreSQL for the whole run.
//   - CI: TEST_DATABASE_URL (whipl_app) and TEST_DATABASE_MIGRATION_URL (whipl_migrator)
//     point at the service container, where the workflow already ran roles.sql.
//   - Locally: a Testcontainers PostgreSQL with roles.sql applied.
// Then `prisma migrate deploy` runs as the migrator, and both URLs are provided to tests.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    migrationUrl: string;
  }
}

/** Same image as infra/compose/compose.dev.yml. */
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
  };
  const db =
    fromEnv.databaseUrl && fromEnv.migrationUrl
      ? {
          container: undefined,
          databaseUrl: fromEnv.databaseUrl,
          migrationUrl: fromEnv.migrationUrl,
        }
      : await startContainer();

  await runPrisma(['migrate', 'deploy'], db.migrationUrl);
  project.provide('databaseUrl', db.databaseUrl);
  project.provide('migrationUrl', db.migrationUrl);

  return async () => {
    await db.container?.stop();
  };
}
