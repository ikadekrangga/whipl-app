// setupFiles for the integration project: every test file starts with empty tables.
import { PrismaPg } from '@prisma/adapter-pg';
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

beforeAll(truncateAll);
