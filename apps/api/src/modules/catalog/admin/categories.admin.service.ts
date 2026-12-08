import { Injectable } from '@nestjs/common';
import type { AdminCategory, CategoryCreate, CategoryUpdate } from '@whipl/shared';

import type { Actor } from '../../../common/http/audit-context.js';
import { AppError } from '../../../common/errors/app-error.js';
import { TransactionRunner } from '../../../infra/prisma/transaction.js';
import { AuditService } from '../../audit/audit.service.js';
import { type CategoryWithCount, CategoryRepository } from '../category.repository.js';
import { ContentInvalidation } from '../content-invalidation.service.js';

const toAdmin = ({
  _count,
  id,
  slug,
  name,
  description,
  orderIndex,
}: CategoryWithCount): AdminCategory => ({
  id,
  slug,
  name,
  description,
  orderIndex,
  seriesCount: _count.series,
});

/** Category CMS. Every write and its audit entry share one transaction. */
@Injectable()
export class CategoriesAdminService {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly invalidation: ContentInvalidation,
  ) {}

  async list(): Promise<AdminCategory[]> {
    return (await this.categories.listWithCounts()).map(toAdmin);
  }

  async create(actor: Actor, body: CategoryCreate): Promise<AdminCategory> {
    const category = await this.transactions.run(async (tx) => {
      const created = await this.categories.create(body, tx);
      await this.audit.record(tx, {
        ...actor,
        action: 'category.create',
        entityType: 'category',
        entityId: created.id,
        metadata: { slug: created.slug },
      });
      return created;
    });
    // A new category has no series yet: nothing public changes.
    return toAdmin({ ...category, _count: { series: 0 } });
  }

  async update(actor: Actor, id: string, body: CategoryUpdate): Promise<AdminCategory> {
    const category = await this.transactions.run(async (tx) => {
      const updated = await this.categories.update(id, body, tx);
      if (updated === null) throw new AppError('not_found');
      await this.audit.record(tx, {
        ...actor,
        action: 'category.update',
        entityType: 'category',
        entityId: id,
        metadata: { slug: updated.slug, fields: Object.keys(body) },
      });
      return this.categories.findWithCount(id, tx);
    });
    if (category === null) throw new AppError('not_found');
    await this.invalidation.categoriesChanged();
    return toAdmin(category);
  }

  /** Admin only; 409 while the category still has series. */
  async delete(actor: Actor, id: string): Promise<void> {
    await this.transactions.run(async (tx) => {
      const deleted = await this.categories.delete(id, tx);
      if (deleted === null) throw new AppError('not_found');
      await this.audit.record(tx, {
        ...actor,
        action: 'category.delete',
        entityType: 'category',
        entityId: id,
        metadata: { slug: deleted.slug },
      });
    });
    await this.invalidation.categoriesChanged();
  }
}
