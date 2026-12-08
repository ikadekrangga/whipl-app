// Schema integration tests (TASKS.md T3.1): a fresh PostgreSQL in a container, roles from
// prisma/sql/roles.sql, `prisma migrate deploy` as whipl_migrator, then queries as whipl_app.
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { PrismaPg } from '@prisma/adapter-pg';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { uuidv7 } from '@whipl/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PrismaClient } from '../../generated/prisma/client.js';

const POSTGRES_IMAGE =
  'postgres:17.12-alpine3.24@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73';
const PASSWORD = 'whipl_test';
const apiRoot = fileURLToPath(new URL('../../../', import.meta.url));
const prismaCli = fileURLToPath(
  new URL('../../../node_modules/prisma/build/index.js', import.meta.url),
);
const run = promisify(execFile);

function prisma(args: string[], migrationUrl: string): ReturnType<typeof run> {
  return run(process.execPath, [prismaCli, ...args], {
    cwd: apiRoot,
    // The Prisma CLI child needs PATH etc. plus the container URL; not app configuration.
    // eslint-disable-next-line no-restricted-properties
    env: { ...process.env, DATABASE_MIGRATION_URL: migrationUrl },
  });
}

describe('database schema', () => {
  let container: StartedPostgreSqlContainer;
  let migrationUrl: string;
  let db: PrismaClient;
  let seriesId: string;

  beforeAll(async () => {
    container = await new PostgreSqlContainer(POSTGRES_IMAGE)
      .withDatabase('whipl')
      .withCopyFilesToContainer([
        { source: `${apiRoot}prisma/sql/roles.sql`, target: '/whipl/roles.sql' },
      ])
      .start();
    const roles = await container.exec([
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      container.getUsername(),
      '-d',
      'whipl',
      '-v',
      `migrator_password=${PASSWORD}`,
      '-v',
      `app_password=${PASSWORD}`,
      '-v',
      `readonly_password=${PASSWORD}`,
      '-f',
      '/whipl/roles.sql',
    ]);
    expect(roles.exitCode, roles.output).toBe(0);

    const base = `${container.getHost()}:${container.getPort()}/whipl`;
    migrationUrl = `postgresql://whipl_migrator:${PASSWORD}@${base}`;
    db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: `postgresql://whipl_app:${PASSWORD}@${base}` }),
    });

    // AC1: migrate deploy succeeds on an empty database.
    await prisma(['migrate', 'deploy'], migrationUrl);

    const category = await db.category.create({
      data: { id: uuidv7(), slug: 'dasar', name: 'Dasar' },
    });
    const series = await db.series.create({
      data: { id: uuidv7(), categoryId: category.id, slug: 'array-dasar', title: 'Array Dasar' },
    });
    seriesId = series.id;
  }, 180_000);

  afterAll(async () => {
    await db?.$disconnect();
    await container?.stop();
  });

  function lesson(slug: string, orderIndex: number, extra: { title?: string } = {}) {
    return { id: uuidv7(), seriesId, slug, title: extra.title ?? slug, orderIndex };
  }

  it('AC2: migrate diff between schema and database is empty', async () => {
    const { stdout } = await prisma(
      [
        'migrate',
        'diff',
        '--from-config-datasource',
        '--to-schema',
        'prisma/schema.prisma',
        '--exit-code',
      ],
      migrationUrl,
    );
    expect(stdout).toContain('No difference detected');
  }, 60_000);

  it('rejects a duplicate lesson slug in the same series', async () => {
    await db.lesson.create({ data: lesson('loop-for', 0) });
    await expect(db.lesson.create({ data: lesson('loop-for', 1) })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('rejects a one-character display_name (CHECK)', async () => {
    await expect(
      db.user.create({ data: { id: uuidv7(), email: 'a@whipl.test', displayName: 'A' } }),
    ).rejects.toThrow(/users_display_name_check/);
  });

  it('swaps order_index of two lessons in one transaction (deferred unique)', async () => {
    const a = await db.lesson.create({ data: lesson('swap-a', 10) });
    const b = await db.lesson.create({ data: lesson('swap-b', 11) });
    await db.$transaction([
      db.lesson.update({ where: { id: a.id }, data: { orderIndex: 11 } }),
      db.lesson.update({ where: { id: b.id }, data: { orderIndex: 10 } }),
    ]);
    const rows = await db.lesson.findMany({
      where: { id: { in: [a.id, b.id] } },
      select: { slug: true, orderIndex: true },
      orderBy: { orderIndex: 'asc' },
    });
    expect(rows).toEqual([
      { slug: 'swap-b', orderIndex: 10 },
      { slug: 'swap-a', orderIndex: 11 },
    ]);
  });

  it('fills search_vector automatically', async () => {
    const { id } = await db.lesson.create({
      data: lesson('konvolusi-2d', 20, { title: 'Konvolusi Citra' }),
    });
    const [row] = await db.$queryRaw<{ vector: string }[]>`
      SELECT search_vector::text AS vector FROM lessons WHERE id = ${id}::uuid`;
    expect(row?.vector).toContain("'konvolusi':1A");
    expect(row?.vector).toContain("'citra':2A");
  });

  it('keeps audit_logs append-only for whipl_app', async () => {
    await db.auditLog.create({ data: { action: 'test.created', entityType: 'test' } });
    await expect(db.$executeRaw`UPDATE audit_logs SET action = 'x'`).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.$executeRaw`DELETE FROM audit_logs`).rejects.toThrow(/permission denied/);
  });
});
