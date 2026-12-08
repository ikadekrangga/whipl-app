// Large dataset for performance tests (DATABASE_DESIGN.md §7, TASKS.md T12.2):
// 50 series, 2,000 lessons, 10,000 users and 200,000 progress rows, in a separate
// "uji-performa" category. Idempotent: only missing rows are inserted. Never in production.
//   pnpm db:seed:large
import { pathToFileURL } from 'node:url';

import { PrismaPg } from '@prisma/adapter-pg';
import { uuidv7 } from '@whipl/shared';

import { hashPassword } from '../src/common/security/password-hash.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { loadSeedEnv, type SeedEnv } from '../src/infra/config/seed-env.js';

export const LARGE = {
  series: 50,
  lessonsPerSeries: 40,
  users: 10_000,
  progressPerUser: 20,
} as const;

const CATEGORY_SLUG = 'uji-performa';
const BATCH = 5_000;
const TOPICS = ['erosi', 'dilasi', 'konvolusi', 'padding', 'threshold', 'median', 'sobel', 'otsu'];

const pad = (n: number, width: number): string => String(n).padStart(width, '0');
const seriesSlug = (s: number): string => `performa-series-${pad(s, 2)}`;
const lessonSlug = (l: number): string => `lesson-${pad(l, 2)}`;
const userEmail = (u: number): string => `pengguna-${pad(u, 5)}@load.whipl.local`;

function lessonContent(s: number, l: number): string {
  const topic = TOPICS[(s + l) % TOPICS.length] ?? 'array';
  return [
    `Materi uji performa tentang ${topic} untuk series ${s} lesson ${l}.`,
    `Paragraf ini berisi kata kunci ${topic} agar indeks pencarian full-text punya data.`,
    `Rumus contoh: $g(y, x) = T(f(y, x))$.`,
  ].join('\n\n');
}

async function insertInBatches<T>(rows: T[], insert: (batch: T[]) => Promise<unknown>) {
  for (let start = 0; start < rows.length; start += BATCH) {
    await insert(rows.slice(start, start + BATCH));
  }
}

export interface LargeSeedSummary {
  series: number;
  lessons: number;
  users: number;
  progress: number;
}

export async function seedLarge(
  db: PrismaClient,
  env: Pick<SeedEnv, 'NODE_ENV' | 'SEED_DEFAULT_PASSWORD'>,
): Promise<LargeSeedSummary> {
  if (env.NODE_ENV === 'production') throw new Error('seed:large never runs in production');
  if (env.SEED_DEFAULT_PASSWORD === undefined) throw new Error('SEED_DEFAULT_PASSWORD is required');
  const now = new Date();

  const { id: categoryId } = await db.category.upsert({
    where: { slug: CATEGORY_SLUG },
    create: { id: uuidv7(), slug: CATEGORY_SLUG, name: 'Uji Performa', orderIndex: 99 },
    update: {},
    select: { id: true },
  });

  // Series: slug is a plain unique constraint, so ON CONFLICT DO NOTHING works.
  await db.series.createMany({
    data: Array.from({ length: LARGE.series }, (_, s) => ({
      id: uuidv7(),
      categoryId,
      slug: seriesSlug(s),
      title: `Series Performa ${s}`,
      summary: `Data uji performa ${s}.`,
      orderIndex: s,
      status: 'published' as const,
      publishedAt: now,
    })),
    skipDuplicates: true,
  });
  const seriesRows = await db.series.findMany({
    where: { categoryId },
    select: { id: true, slug: true },
  });
  const seriesIds = new Map(seriesRows.map((row) => [row.slug, row.id]));

  // Lessons: the deferrable (series_id, order_index) constraint cannot be an ON CONFLICT
  // arbiter, so insert only the lessons that do not exist yet.
  const existing = new Set(
    (
      await db.lesson.findMany({
        where: { seriesId: { in: [...seriesIds.values()] } },
        select: { seriesId: true, slug: true },
      })
    ).map((row) => `${row.seriesId}/${row.slug}`),
  );
  const newLessons = [];
  for (let s = 0; s < LARGE.series; s++) {
    const seriesId = seriesIds.get(seriesSlug(s));
    if (seriesId === undefined) throw new Error(`series ${seriesSlug(s)} missing`);
    for (let l = 0; l < LARGE.lessonsPerSeries; l++) {
      if (existing.has(`${seriesId}/${lessonSlug(l)}`)) continue;
      newLessons.push({
        id: uuidv7(),
        seriesId,
        slug: lessonSlug(l),
        title: `Lesson ${l} — ${TOPICS[(s + l) % TOPICS.length] ?? 'array'}`,
        summary: `Ringkasan lesson ${l}.`,
        contentMd: lessonContent(s, l),
        orderIndex: l,
        status: 'published' as const,
        publishedAt: now,
      });
    }
  }
  await insertInBatches(newLessons, (data) => db.lesson.createMany({ data }));

  // Users share one hash: hashing 10,000 passwords would dominate the run time.
  const passwordHash = await hashPassword(env.SEED_DEFAULT_PASSWORD);
  const users = Array.from({ length: LARGE.users }, (_, u) => ({
    id: uuidv7(),
    email: userEmail(u),
    displayName: `Pengguna ${u}`,
    passwordHash,
  }));
  await insertInBatches(users, (data) => db.user.createMany({ data, skipDuplicates: true }));

  const lessonIds = (
    await db.lesson.findMany({
      where: { seriesId: { in: [...seriesIds.values()] } },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
  ).map((row) => row.id);
  const userIds = (
    await db.user.findMany({
      where: { email: { endsWith: '@load.whipl.local' } },
      select: { id: true },
      orderBy: { email: 'asc' },
    })
  ).map((row) => row.id);

  // Each user gets 20 distinct lessons: (7u + 101k) mod 2000 is distinct for k < 20.
  const progress = [];
  for (const [u, userId] of userIds.entries()) {
    for (let k = 0; k < LARGE.progressPerUser; k++) {
      const lessonId = lessonIds[(7 * u + 101 * k) % lessonIds.length];
      if (lessonId === undefined) continue;
      const completed = k % 2 === 0;
      progress.push({
        userId,
        lessonId,
        status: completed ? ('completed' as const) : ('in_progress' as const),
        completedAt: completed ? now : null,
      });
    }
  }
  await insertInBatches(progress, (data) =>
    db.lessonProgress.createMany({ data, skipDuplicates: true }),
  );

  return {
    series: seriesIds.size,
    lessons: lessonIds.length,
    users: userIds.length,
    progress: progress.length,
  };
}

async function main(): Promise<void> {
  const env = loadSeedEnv();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  const started = performance.now();
  try {
    const summary = await seedLarge(db, env);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(`seed:large done in ${seconds} s:`, summary);
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
