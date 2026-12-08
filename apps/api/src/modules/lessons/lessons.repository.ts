import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

const publicLessonSelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  contentMd: true,
  estimatedMinutes: true,
  orderIndex: true,
  seriesId: true,
  series: { select: { slug: true, title: true } },
  visualizations: {
    orderBy: { orderIndex: 'asc' },
    select: { id: true, visualizerType: true, visualizerVersion: true, title: true, config: true },
  },
} satisfies Prisma.LessonSelect;

export type PublicLessonRow = Prisma.LessonGetPayload<{ select: typeof publicLessonSelect }>;
export interface LessonLinkRow {
  slug: string;
  title: string;
  orderIndex: number;
}

/** Published lessons for the public pages. */
@Injectable()
export class LessonsRepository extends BaseRepository {
  /**
   * One Prisma query (lesson + series + visualizations, a fixed number of SQL statements);
   * null unless both the lesson and its series are published.
   */
  findPublished(seriesSlug: string, lessonSlug: string, tx?: Tx): Promise<PublicLessonRow | null> {
    return this.db(tx).lesson.findFirst({
      where: {
        slug: lessonSlug,
        status: 'published',
        series: { slug: seriesSlug, status: 'published' },
      },
      select: publicLessonSelect,
    });
  }

  /** The published lessons of a series in order, for prev/next (one query). */
  listPublishedLinks(seriesId: string, tx?: Tx): Promise<LessonLinkRow[]> {
    return this.db(tx).lesson.findMany({
      where: { seriesId, status: 'published' },
      orderBy: { orderIndex: 'asc' },
      select: { slug: true, title: true, orderIndex: true },
    });
  }
}
