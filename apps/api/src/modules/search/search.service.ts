import { Injectable } from '@nestjs/common';
import type { SearchQuery, SearchResponse } from '@whipl/shared';

import { parseHeadline, toTsQuery } from './search-query.js';
import { SearchRepository } from './search.repository.js';

/** PRD FR-10. */
@Injectable()
export class SearchService {
  constructor(private readonly repository: SearchRepository) {}

  async search({ q, limit }: SearchQuery): Promise<SearchResponse> {
    const tsQuery = toTsQuery(q);
    if (tsQuery === null) return { items: [] };
    const rows = await this.repository.search(tsQuery, limit);
    return {
      items: rows.map(({ headline, ...row }) => ({ ...row, ...parseHeadline(headline) })),
    };
  }
}
