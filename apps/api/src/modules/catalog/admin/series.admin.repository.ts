import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import { AppError } from '../../../common/errors/app-error.js';
import type {
  ContentStatus,
  Difficulty,
  Prisma,
  Series,
} from '../../../generated/prisma/client.js';
import { BaseRepository } from '../../../infra/prisma/base.repository.js';
import { defined } from '../../../infra/prisma/defined.js';
import { isForeignKeyViolation, isUniqueViolation } from '../../../infra/prisma/errors.js';
import type { Tx } from '../../../infra/prisma/transaction.js';

export interface SeriesFields {
  categoryId?: string | undefined;
  slug?: string | undefined;
  title?: string | undefined;
  summary?: string | null | undefined;
  descriptionMd?: string | null | undefined;
  difficulty?: Difficulty | undefined;
  orderIndex?: number | undefined;
}

export interface SeriesChange extends SeriesFields {
  status?: ContentStatus | undefined;
  publishedAt?: Date | null | undefined;
  updatedById: string;
}

const lessonItemSelect = {
  id: true,
  slug: true,
  title: true,
  status: true,
  orderIndex: true,
  version: true,
} satisfies Prisma.LessonSelect;

export type SeriesWithLessons = Series & {
  lessons: Prisma.LessonGetPayload<{ select: typeof lessonItemSelect }>[];
};

/** Maps constraint errors of a series write to API errors. */
function writeError(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new AppError('slug_taken', { detail: 'Slug series sudah dipakai.' });
  }
  if (isForeignKeyViolation(error)) {
    throw new AppError('validation_failed', {
      detail: 'Category tidak ditemukan.',
      errors: [{ path: 'categoryId', message: 'Category tidak ditemukan' }],
    });
  }
  throw error;
}

/** Series of every status, for the CMS. */
@Injectable()
export class SeriesAdminRepository extends BaseRepository {
  /** Newest first (UUID v7 ids sort by creation time); fetches one extra row to find a next page. */
  list(
    filter: {
      status?: ContentStatus | undefined;
      categoryId?: string | undefined;
      cursor?: string | undefined;
      limit: number;
    },
    tx?: Tx,
  ): Promise<Series[]> {
    return this.db(tx).series.findMany({
      where: {
        ...(filter.status === undefined ? {} : { status: filter.status }),
        ...(filter.categoryId === undefined ? {} : { categoryId: filter.categoryId }),
        ...(filter.cursor === undefined ? {} : { id: { lt: filter.cursor } }),
      },
      orderBy: { id: 'desc' },
      take: filter.limit + 1,
    });
  }

  findWithLessons(id: string, tx?: Tx): Promise<SeriesWithLessons | null> {
    return this.db(tx).series.findUnique({
      where: { id },
      include: { lessons: { orderBy: { orderIndex: 'asc' }, select: lessonItemSelect } },
    });
  }

  findById(id: string, tx?: Tx): Promise<Series | null> {
    return this.db(tx).series.findUnique({ where: { id } });
  }

  async create(
    data: SeriesFields & { categoryId: string; slug: string; title: string; createdById: string },
    tx?: Tx,
  ): Promise<Series> {
    try {
      return await this.db(tx).series.create({
        data: {
          id: uuidv7(),
          ...defined(data),
          status: 'draft',
          updatedById: data.createdById,
        },
      });
    } catch (error) {
      return writeError(error);
    }
  }

  /** Optimistic locking: false when `version` is no longer current (0 rows updated). */
  async updateVersioned(
    id: string,
    version: number,
    change: SeriesChange,
    tx?: Tx,
  ): Promise<boolean> {
    try {
      const { count } = await this.db(tx).series.updateMany({
        where: { id, version },
        data: { ...defined(change), version: { increment: 1 } },
      });
      return count === 1;
    } catch (error) {
      return writeError(error);
    }
  }

  countPublishedLessons(seriesId: string, tx?: Tx): Promise<number> {
    return this.db(tx).lesson.count({ where: { seriesId, status: 'published' } });
  }

  async lessonIds(seriesId: string, tx?: Tx): Promise<string[]> {
    const rows = await this.db(tx).lesson.findMany({ where: { seriesId }, select: { id: true } });
    return rows.map((row) => row.id);
  }

  /**
   * New positions 0..n−1. UNIQUE (series_id, order_index) is DEFERRABLE INITIALLY DEFERRED,
   * so the swaps in between do not conflict; it is checked at commit.
   */
  async setLessonOrder(seriesId: string, lessonIds: string[], tx: Tx): Promise<void> {
    for (const [orderIndex, id] of lessonIds.entries()) {
      await tx.lesson.updateMany({ where: { id, seriesId }, data: { orderIndex } });
    }
  }
}
