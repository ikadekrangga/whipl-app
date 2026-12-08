import { verify } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inject } from 'vitest';

import { seed } from '../../prisma/seed.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { truncateAll } from '../setup/reset.js';

const PASSWORD = 'seed-test-password';

describe('prisma/seed.ts', () => {
  let db: PrismaClient;

  beforeAll(() => {
    // As whipl_app, like `pnpm db:seed` with DATABASE_URL.
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: inject('databaseUrl') }) });
  });

  beforeEach(truncateAll);

  afterAll(async () => {
    await db.$disconnect();
  });

  async function counts() {
    const [categories, series, lessons, publishedLessons, users] = await Promise.all([
      db.category.count(),
      db.series.count({ where: { status: 'published' } }),
      db.lesson.count(),
      db.lesson.count({ where: { status: 'published' } }),
      db.user.count(),
    ]);
    return { categories, series, lessons, publishedLessons, users };
  }

  it('creates 2 categories, 4 series, 16 published lessons and 3 dev users', async () => {
    await expect(seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD })).resolves.toEqual({
      categories: 2,
      series: 4,
      lessons: 16,
      users: 3,
    });
    expect(await counts()).toEqual({
      categories: 2,
      series: 4,
      lessons: 16,
      publishedLessons: 16,
      users: 3,
    });

    const admin = await db.user.findUniqueOrThrow({ where: { email: 'admin@whipl.local' } });
    expect(admin.role).toBe('admin');
    expect(admin.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(verify(admin.passwordHash ?? '', PASSWORD)).resolves.toBe(true);

    // Lessons keep the PRD order and are searchable (search_vector is generated).
    const s3 = await db.series.findUniqueOrThrow({
      where: { slug: 'morphological-image-processing' },
      include: { lessons: { orderBy: { orderIndex: 'asc' }, select: { slug: true } } },
    });
    expect(s3.lessons.map((lesson) => lesson.slug)).toEqual([
      'citra-biner-dan-structuring-element',
      'erosi',
      'dilasi',
      'opening-dan-closing',
      'boundary-extraction-dan-hole-filling',
    ]);
    const hits = await db.$queryRaw<{ slug: string }[]>`
      SELECT slug FROM lessons
      WHERE status = 'published' AND search_vector @@ plainto_tsquery('simple', 'erosi')
      ORDER BY ts_rank(search_vector, plainto_tsquery('simple', 'erosi')) DESC LIMIT 3`;
    expect(hits.map((hit) => hit.slug)).toContain('erosi');
  });

  it('is idempotent: seeding twice leaves the same rows and ids', async () => {
    await seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD });
    const before = await counts();
    const idsBefore = await db.lesson.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
    const adminBefore = await db.user.findUniqueOrThrow({ where: { email: 'admin@whipl.local' } });

    await seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD });

    expect(await counts()).toEqual(before);
    expect(await db.lesson.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).toEqual(
      idsBefore,
    );
    const adminAfter = await db.user.findUniqueOrThrow({ where: { email: 'admin@whipl.local' } });
    expect(adminAfter.passwordHash).toBe(adminBefore.passwordHash);
  });

  it('creates no dev users with NODE_ENV=production (and needs no password)', async () => {
    await expect(seed(db, { NODE_ENV: 'production' })).resolves.toMatchObject({ users: 0 });
    expect(await counts()).toEqual({
      categories: 2,
      series: 4,
      lessons: 16,
      publishedLessons: 16,
      users: 0,
    });
  });

  it('refuses to create dev users without SEED_DEFAULT_PASSWORD', async () => {
    await expect(seed(db, { NODE_ENV: 'development' })).rejects.toThrow(/SEED_DEFAULT_PASSWORD/);
    expect(await db.category.count()).toBe(0);
  });
});
