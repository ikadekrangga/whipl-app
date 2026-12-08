import { Injectable } from '@nestjs/common';
import { uuidv7 } from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import { defined } from '../../infra/prisma/defined.js';
import { isNotFound, isUniqueViolation } from '../../infra/prisma/errors.js';
import type { Tx } from '../../infra/prisma/transaction.js';

const visualizationSelect = {
  id: true,
  lessonId: true,
  visualizerType: true,
  visualizerVersion: true,
  title: true,
  config: true,
  orderIndex: true,
} satisfies Prisma.VisualizationSelect;

export type VisualizationRow = Prisma.VisualizationGetPayload<{
  select: typeof visualizationSelect;
}>;

/** The lesson a visualization belongs to, with what cache invalidation needs. */
export interface LessonRef {
  id: string;
  series: { slug: string };
}

export interface VisualizationFields {
  title?: string | null | undefined;
  config?: Prisma.InputJsonValue | undefined;
  orderIndex?: number | undefined;
  visualizerVersion?: number | undefined;
}

function writeError(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new AppError('conflict', { detail: 'Urutan visualization sudah dipakai di lesson ini.' });
  }
  throw error;
}

/** Visualizations of a lesson (any status), for the CMS. */
@Injectable()
export class VisualizationsRepository extends BaseRepository {
  findLesson(lessonId: string, tx?: Tx): Promise<LessonRef | null> {
    return this.db(tx).lesson.findUnique({
      where: { id: lessonId },
      select: { id: true, series: { select: { slug: true } } },
    });
  }

  findById(id: string, tx?: Tx): Promise<VisualizationRow | null> {
    return this.db(tx).visualization.findUnique({ where: { id }, select: visualizationSelect });
  }

  /** The position after the last visualization of the lesson. */
  async nextOrderIndex(lessonId: string, tx?: Tx): Promise<number> {
    const { _max } = await this.db(tx).visualization.aggregate({
      where: { lessonId },
      _max: { orderIndex: true },
    });
    return (_max.orderIndex ?? -1) + 1;
  }

  async create(
    data: {
      lessonId: string;
      visualizerType: string;
      visualizerVersion: number;
      title: string | null;
      config: Prisma.InputJsonValue;
      orderIndex: number;
    },
    tx?: Tx,
  ): Promise<VisualizationRow> {
    try {
      return await this.db(tx).visualization.create({
        data: { id: uuidv7(), ...data },
        select: visualizationSelect,
      });
    } catch (error) {
      return writeError(error);
    }
  }

  async update(id: string, data: VisualizationFields, tx?: Tx): Promise<VisualizationRow> {
    try {
      return await this.db(tx).visualization.update({
        where: { id },
        data: defined(data),
        select: visualizationSelect,
      });
    } catch (error) {
      return writeError(error);
    }
  }

  /** false when it was already gone. */
  async delete(id: string, tx?: Tx): Promise<boolean> {
    try {
      await this.db(tx).visualization.delete({ where: { id } });
      return true;
    } catch (error) {
      if (isNotFound(error)) return false;
      throw error;
    }
  }
}
