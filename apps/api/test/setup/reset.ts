// setupFiles for the integration project: every test file starts with empty tables and
// an empty Redis.
import { PrismaPg } from '@prisma/adapter-pg';
import { Redis } from 'ioredis';
import { beforeAll, inject } from 'vitest';

import { PrismaClient } from '../../src/generated/prisma/client.js';

/** Truncates every table except the migration history, as the migrator (table owner). */
export async function truncateAll(): Promise<void> {
  const owner = new PrismaClient({
    adapter: new PrismaPg({ connectionString: inject('migrationUrl') }),
  });
  try {
    await owner.$executeRaw`
      DO $$
      DECLARE tables text;
      BEGIN
        SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO tables
        FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations';
        IF tables IS NOT NULL THEN
          EXECUTE 'TRUNCATE ' || tables || ' RESTART IDENTITY CASCADE';
        END IF;
      END
      $$`;
  } finally {
    await owner.$disconnect();
  }
}

/** Empties the Redis database used by the tests. */
export async function flushRedis(): Promise<void> {
  const redis = new Redis(inject('redisUrl'));
  try {
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
}

beforeAll(async () => {
  await Promise.all([truncateAll(), flushRedis()]);
});
