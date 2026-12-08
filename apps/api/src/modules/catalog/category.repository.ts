import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';
import type { Category } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import { defined } from '../../infra/prisma/defined.js';
import { isForeignKeyViolation, isNotFound, isUniqueViolation } from '../../infra/prisma/errors.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export interface NewCategory {
  slug: string;
  name: string;
  description?: string | null | undefined;
  orderIndex?: number | undefined;
}

export type CategoryChange = { [K in keyof NewCategory]?: NewCategory[K] | undefined };

export type CategoryWithCount = Category & { _count: { series: number } };

const slugTaken = (error: unknown): never => {
  if (isUniqueViolation(error)) {
    throw new AppError('slug_taken', { detail: 'Slug category sudah dipakai.' });
  }
  throw error;
};

/** Category data access. */
@Injectable()
export class CategoryRepository extends BaseRepository {
  /** Throws slug_taken when the slug is in use. */
  async create(data: NewCategory, tx?: Tx): Promise<Category> {
    try {
      return await this.db(tx).category.create({ data: { id: uuidv7(), ...defined(data) } });
    } catch (error) {
      return slugTaken(error);
    }
  }

  /** null when the category does not exist; throws slug_taken on a duplicate slug. */
  async update(id: string, data: CategoryChange, tx?: Tx): Promise<Category | null> {
    try {
      return await this.db(tx).category.update({ where: { id }, data: defined(data) });
    } catch (error) {
      if (isNotFound(error)) return null;
      return slugTaken(error);
    }
  }

  /** null when it does not exist; throws conflict while series still reference it. */
  async delete(id: string, tx?: Tx): Promise<Category | null> {
    try {
      return await this.db(tx).category.delete({ where: { id } });
    } catch (error) {
      if (isNotFound(error)) return null;
      if (isForeignKeyViolation(error)) {
        throw new AppError('conflict', { detail: 'Category masih punya series.' });
      }
      throw error;
    }
  }

  /** Every category with its number of series (all statuses), for the CMS. */
  listWithCounts(tx?: Tx): Promise<CategoryWithCount[]> {
    return this.db(tx).category.findMany({
      orderBy: [{ orderIndex: 'asc' }, { slug: 'asc' }],
      include: { _count: { select: { series: true } } },
    });
  }

  findWithCount(id: string, tx?: Tx): Promise<CategoryWithCount | null> {
    return this.db(tx).category.findUnique({
      where: { id },
      include: { _count: { select: { series: true } } },
    });
  }

  /** Every category in display order (categories have no publication status). */
  listAll(tx?: Tx): Promise<Category[]> {
    return this.db(tx).category.findMany({ orderBy: [{ orderIndex: 'asc' }, { slug: 'asc' }] });
  }

  findBySlug(slug: string, tx?: Tx): Promise<Category | null> {
    return this.db(tx).category.findUnique({ where: { slug } });
  }
}
