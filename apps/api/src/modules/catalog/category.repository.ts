import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import type { Category } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export interface NewCategory {
  slug: string;
  name: string;
  description?: string;
  orderIndex?: number;
}

/** Category data access. */
@Injectable()
export class CategoryRepository extends BaseRepository {
  create(data: NewCategory, tx?: Tx): Promise<Category> {
    return this.db(tx).category.create({ data: { id: uuidv7(), ...data } });
  }

  /** Every category in display order (categories have no publication status). */
  listAll(tx?: Tx): Promise<Category[]> {
    return this.db(tx).category.findMany({ orderBy: [{ orderIndex: 'asc' }, { slug: 'asc' }] });
  }

  findBySlug(slug: string, tx?: Tx): Promise<Category | null> {
    return this.db(tx).category.findUnique({ where: { slug } });
  }
}
