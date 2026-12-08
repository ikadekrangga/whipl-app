import { Injectable } from '@nestjs/common';

import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';
import { START, STOP } from './search-query.js';

export interface SearchRow {
  lessonSlug: string;
  seriesSlug: string;
  title: string;
  headline: string;
}

const HEADLINE_OPTIONS = `StartSel=${START},StopSel=${STOP},MaxWords=30,MinWords=12,MaxFragments=1`;

/** Full-text search (DATABASE_DESIGN.md §3.6): lessons.search_vector with its GIN index. */
@Injectable()
export class SearchRepository extends BaseRepository {
  /**
   * Published lessons of published series, best rank first. `tsQuery` comes from toTsQuery
   * and is still passed as a parameter. The status filter matches the partial GIN index.
   */
  search(tsQuery: string, limit: number, tx?: Tx): Promise<SearchRow[]> {
    return this.db(tx).$queryRaw<SearchRow[]>`
      SELECT l.slug AS "lessonSlug", s.slug AS "seriesSlug", l.title,
             ts_headline('simple', translate(l.content_md, ${START + STOP}, ''), query,
                         ${HEADLINE_OPTIONS}) AS headline
      FROM lessons l
      JOIN series s ON s.id = l.series_id,
           to_tsquery('simple', ${tsQuery}) AS query
      WHERE l.status = 'published' AND s.status = 'published' AND l.search_vector @@ query
      ORDER BY ts_rank(l.search_vector, query) DESC, l.id
      LIMIT ${limit}`;
  }
}
