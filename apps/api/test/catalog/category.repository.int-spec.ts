import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { TransactionRunner } from '../../src/infra/prisma/transaction.js';
import { CategoryRepository } from '../../src/modules/catalog/category.repository.js';
import { createTestApp, type IntegrationApp } from '../setup/app.js';

describe('CategoryRepository (example repository)', () => {
  let t: IntegrationApp;
  let categories: CategoryRepository;
  let transactions: TransactionRunner;

  beforeAll(async () => {
    t = await createTestApp();
    categories = new CategoryRepository(t.prisma);
    transactions = t.app.get(TransactionRunner);
  });

  afterAll(async () => {
    await t.app.close();
  });

  it('inserts a category and finds it by slug', async () => {
    const created = await categories.create({ slug: 'array-dan-loop', name: 'Array & Loop' });
    expect(created.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/); // UUID v7
    await expect(categories.findBySlug('array-dan-loop')).resolves.toMatchObject({
      id: created.id,
      name: 'Array & Loop',
      orderIndex: 0,
    });
  });

  it('returns null for an unknown slug', async () => {
    await expect(categories.findBySlug('tidak-ada')).resolves.toBeNull();
  });

  it('commits writes made through tx when the work resolves', async () => {
    await transactions.run(async (tx) => {
      await categories.create({ slug: 'citra', name: 'Pengolahan Citra' }, tx);
      // Visible inside the transaction...
      await expect(categories.findBySlug('citra', tx)).resolves.not.toBeNull();
    });
    // ...and after commit.
    await expect(categories.findBySlug('citra')).resolves.not.toBeNull();
  });

  it('rolls back every write in tx when the work throws', async () => {
    await expect(
      transactions.run(async (tx) => {
        await categories.create({ slug: 'sementara', name: 'Sementara' }, tx);
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');
    await expect(categories.findBySlug('sementara')).resolves.toBeNull();
  });
});
