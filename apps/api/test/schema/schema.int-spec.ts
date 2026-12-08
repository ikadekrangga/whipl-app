// Schema integration tests (TASKS.md T3.1), as whipl_app against the migrated database
// from test/setup/db.ts.
import { PrismaPg } from '@prisma/adapter-pg';
import { uuidv7 } from '@whipl/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

import { PrismaClient } from '../../src/generated/prisma/client.js';
import { runPrisma } from '../setup/db.js';

describe('database schema', () => {
  let db: PrismaClient;
  let seriesId: string;

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: inject('databaseUrl') }) });
    const category = await db.category.create({
      data: { id: uuidv7(), slug: 'dasar', name: 'Dasar' },
    });
    const series = await db.series.create({
      data: { id: uuidv7(), categoryId: category.id, slug: 'array-dasar', title: 'Array Dasar' },
    });
    seriesId = series.id;
  });

  afterAll(async () => {
    await db.$disconnect();
  });

  function lesson(slug: string, orderIndex: number, extra: { title?: string } = {}) {
    return { id: uuidv7(), seriesId, slug, title: extra.title ?? slug, orderIndex };
  }

  it('AC2: migrate diff between schema and database is empty', async () => {
    const { stdout } = await runPrisma(
      [
        'migrate',
        'diff',
        '--from-config-datasource',
        '--to-schema',
        'prisma/schema.prisma',
        '--exit-code',
      ],
      inject('migrationUrl'),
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
