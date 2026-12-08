import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CategoryRepository } from '../../src/modules/catalog/category.repository.js';
import { createTestApp, type IntegrationApp } from './app.js';
import { truncateAll } from './reset.js';

describe('truncateAll (runs before every integration test file)', () => {
  let t: IntegrationApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('empties the tables, including append-only audit_logs, and keeps migrations', async () => {
    const categories = new CategoryRepository(t.prisma);
    await categories.create({ slug: 'akan-dihapus', name: 'Akan Dihapus' });
    await t.prisma.auditLog.create({ data: { action: 'test.created', entityType: 'test' } });

    await truncateAll();

    await expect(categories.findBySlug('akan-dihapus')).resolves.toBeNull();
    await expect(t.prisma.auditLog.count()).resolves.toBe(0);
    const [{ applied }] = await t.prisma.$queryRaw<[{ applied: bigint }]>`
      SELECT count(*) AS applied FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
    expect(applied).toBeGreaterThan(0n);
  });
});
