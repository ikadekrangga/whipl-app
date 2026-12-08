import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import { AppError } from '../../../common/errors/app-error.js';
import type { ContentStatus, Lesson, Prisma } from '../../../generated/prisma/client.js';
import { BaseRepository } from '../../../infra/prisma/base.repository.js';
import { defined } from '../../../infra/prisma/defined.js';
import { isUniqueViolation } from '../../../infra/prisma/errors.js';
import type { Tx } from '../../../infra/prisma/transaction.js';

export interface LessonFields {
  slug?: string | undefined;
  title?: string | undefined;
  summary?: string | null | undefined;
  contentMd?: string | undefined;
  estimatedMinutes?: number | undefined;
}

export interface LessonChange extends LessonFields {
  status?: ContentStatus | undefined;
  publishedAt?: Date | null | undefined;
  updatedById: string;
}

const visualizationSelect = {
  id: true,
  visualizerType: true,
  visualizerVersion: true,
  title: true,
  config: true,
  orderIndex: true,
} satisfies Prisma.VisualizationSelect;

export type LessonWithVisualizations = Lesson & {
  visualizations: Prisma.VisualizationGetPayload<{ select: typeof visualizationSelect }>[];
};

export type LessonWithSeries = LessonWithVisualizations & { series: { slug: string } };

function writeError(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new AppError('slug_taken', { detail: 'Slug lesson sudah dipakai di series ini.' });
  }
  throw error;
}

/** Lessons of every status, for the CMS. */
@Injectable()
export class LessonsAdminRepository extends BaseRepository {
  findDetail(id: string, tx?: Tx): Promise<LessonWithSeries | null> {
    return this.db(tx).lesson.findUnique({
      where: { id },
      include: {
        series: { select: { slug: true } },
        visualizations: { orderBy: { orderIndex: 'asc' }, select: visualizationSelect },
      },
    });
  }

  findSeries(seriesId: string, tx?: Tx): Promise<{ id: string; slug: string } | null> {
    return this.db(tx).series.findUnique({
      where: { id: seriesId },
      select: { id: true, slug: true },
    });
  }

  /** The position after the last lesson of the series. */
  async nextOrderIndex(seriesId: string, tx?: Tx): Promise<number> {
    const { _max } = await this.db(tx).lesson.aggregate({
      where: { seriesId },
      _max: { orderIndex: true },
    });
    return (_max.orderIndex ?? -1) + 1;
  }

  async create(
    data: LessonFields & {
      slug: string;
      title: string;
    } & { seriesId: string; orderIndex: number; createdById: string },
    tx?: Tx,
  ): Promise<Lesson> {
    try {
      return await this.db(tx).lesson.create({
        data: { id: uuidv7(), ...defined(data), status: 'draft', updatedById: data.createdById },
      });
    } catch (error) {
      return writeError(error);
    }
  }

  /** Optimistic locking: false when `version` is no longer current. */
  async updateVersioned(
    id: string,
    version: number,
    change: LessonChange,
    tx?: Tx,
  ): Promise<boolean> {
    try {
      const { count } = await this.db(tx).lesson.updateMany({
        where: { id, version },
        data: { ...defined(change), version: { increment: 1 } },
      });
      return count === 1;
    } catch (error) {
      return writeError(error);
    }
  }
}
