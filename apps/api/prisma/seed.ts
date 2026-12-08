// Idempotent seed (DATABASE_DESIGN.md §7): categories, series and published lessons from
// PRD.md §5.2 with their visualizations, plus dev users outside production. Upserts by slug / email, in one
// transaction, so running it again changes nothing and a failure leaves no partial data.
//   pnpm db:seed
import { pathToFileURL } from 'node:url';

import { PrismaPg } from '@prisma/adapter-pg';
import { uuidv7 } from '@whipl/shared';
import { registry } from '@whipl/visualizer-engine';

import { hashPassword } from '../src/common/security/password-hash.js';
import { type Prisma, PrismaClient } from '../src/generated/prisma/client.js';
import { loadSeedEnv, type SeedEnv } from '../src/infra/config/seed-env.js';
import { categories, devUsers, series } from './seed-data/index.js';
import type { SeedVisualization } from './seed-data/types.js';

export interface SeedSummary {
  categories: number;
  series: number;
  lessons: number;
  visualizations: number;
  users: number;
}

/** The seed lists only the fields that differ from the plugin's defaultConfig. */
function withDefaults(defaults: unknown, overrides: Record<string, unknown> | undefined): unknown {
  if (overrides === undefined) return defaults;
  return typeof defaults === 'object' && defaults !== null
    ? { ...defaults, ...overrides }
    : overrides;
}

/** Validates a seed visualization through the same registry the API uses (throws if invalid). */
export function visualizationFields({ type, title, config }: SeedVisualization) {
  const plugin = registry.get(type);
  return {
    visualizerType: type,
    visualizerVersion: plugin.version,
    title,
    // configSchema output is plain JSON data (numbers, strings, arrays, objects).
    config: plugin.configSchema.parse(
      withDefaults(plugin.defaultConfig, config),
    ) as Prisma.InputJsonValue,
  };
}

export async function seed(
  db: PrismaClient,
  env: Pick<SeedEnv, 'NODE_ENV' | 'SEED_DEFAULT_PASSWORD'>,
): Promise<SeedSummary> {
  const withUsers = env.NODE_ENV !== 'production';
  if (withUsers && env.SEED_DEFAULT_PASSWORD === undefined) {
    throw new Error('SEED_DEFAULT_PASSWORD is required outside production');
  }
  // Hash outside the transaction: Argon2 is deliberately slow.
  const passwordHash =
    withUsers && env.SEED_DEFAULT_PASSWORD !== undefined
      ? await hashPassword(env.SEED_DEFAULT_PASSWORD)
      : undefined;
  const now = new Date();
  // Validate every config before opening the transaction.
  const visualizations = new Map(
    series.flatMap((s) =>
      s.lessons.map((lesson) => [lesson, (lesson.visualizations ?? []).map(visualizationFields)]),
    ),
  );

  await db.$transaction(
    async (tx) => {
      const categoryIds = new Map<string, string>();
      for (const category of categories) {
        const { id } = await tx.category.upsert({
          where: { slug: category.slug },
          create: { id: uuidv7(), ...category },
          update: category,
          select: { id: true },
        });
        categoryIds.set(category.slug, id);
      }

      for (const { lessons, categorySlug, ...data } of series) {
        const categoryId = categoryIds.get(categorySlug);
        if (categoryId === undefined) throw new Error(`unknown category ${categorySlug}`);
        const fields = { ...data, categoryId, status: 'published' as const };
        const { id: seriesId } = await tx.series.upsert({
          where: { slug: data.slug },
          create: { id: uuidv7(), ...fields, publishedAt: now },
          update: fields,
          select: { id: true },
        });

        // order_index is unique per series but DEFERRABLE, so reordering in place is fine.
        for (const [orderIndex, lesson] of lessons.entries()) {
          const { visualizations: _, ...content } = lesson;
          const lessonFields = { ...content, orderIndex, status: 'published' as const };
          const { id: lessonId } = await tx.lesson.upsert({
            where: { seriesId_slug: { seriesId, slug: lesson.slug } },
            create: { id: uuidv7(), seriesId, ...lessonFields, publishedAt: now },
            update: lessonFields,
            select: { id: true },
          });

          const lessonVisualizations = visualizations.get(lesson) ?? [];
          for (const [index, fields] of lessonVisualizations.entries()) {
            await tx.visualization.upsert({
              where: { lessonId_orderIndex: { lessonId, orderIndex: index } },
              create: { id: uuidv7(), lessonId, orderIndex: index, ...fields },
              update: fields,
            });
          }
          await tx.visualization.deleteMany({
            where: { lessonId, orderIndex: { gte: lessonVisualizations.length } },
          });
        }
      }

      if (passwordHash !== undefined) {
        for (const user of devUsers) {
          await tx.user.upsert({
            where: { email: user.email },
            // The password is set once; re-seeding does not reset a changed password.
            create: { id: uuidv7(), ...user, passwordHash, emailVerifiedAt: now },
            update: { displayName: user.displayName, role: user.role, status: 'active' },
          });
        }
      }
    },
    { timeout: 60_000 },
  );

  return {
    categories: categories.length,
    series: series.length,
    lessons: series.reduce((total, s) => total + s.lessons.length, 0),
    visualizations: [...visualizations.values()].reduce((total, v) => total + v.length, 0),
    users: passwordHash === undefined ? 0 : devUsers.length,
  };
}

async function main(): Promise<void> {
  const env = loadSeedEnv();
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  try {
    const summary = await seed(db, env);
    console.log(`Seed done (${env.NODE_ENV}):`, summary);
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
