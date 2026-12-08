import { Injectable } from '@nestjs/common';

import type { Prisma } from '../../generated/prisma/client.js';
import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

const summarySelect = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  difficulty: true,
  category: { select: { slug: true, name: true } },
  // Counted in the same query (no N+1); drafts are not counted.
  _count: { select: { lessons: { where: { status: 'published' } } } },
} satisfies Prisma.SeriesSelect;

const detailSelect = {
  ...summarySelect,
  descriptionMd: true,
  lessons: {
    where: { status: 'published' },
    orderBy: { orderIndex: 'asc' },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      orderIndex: true,
      estimatedMinutes: true,
    },
  },
} satisfies Prisma.SeriesSelect;

export type SeriesSummaryRow = Prisma.SeriesGetPayload<{ select: typeof summarySelect }>;
export type SeriesDetailRow = Prisma.SeriesGetPayload<{ select: typeof detailSelect }>;

/** Published series for the public catalog. */
@Injectable()
export class SeriesRepository extends BaseRepository {
  listPublished(tx?: Tx): Promise<SeriesSummaryRow[]> {
    return this.db(tx).series.findMany({
      where: { status: 'published' },
      orderBy: [{ category: { orderIndex: 'asc' } }, { orderIndex: 'asc' }, { slug: 'asc' }],
      select: summarySelect,
    });
  }

  /** null when the slug does not exist or the series is not published. */
  findPublished(slug: string, tx?: Tx): Promise<SeriesDetailRow | null> {
    return this.db(tx).series.findFirst({
      where: { slug, status: 'published' },
      select: detailSelect,
    });
  }
}
