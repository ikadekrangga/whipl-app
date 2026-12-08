import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import {
  type SearchQuery,
  searchQuerySchema,
  type SearchResponse,
  searchResponseSchema,
} from '@whipl/shared';

import { Public } from '../../common/decorators/public.decorator.js';
import { PublicCacheInterceptor } from '../../common/http/public-cache.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { SearchService } from './search.service.js';

/** API_SPECIFICATION.md §4.2: same answer for everyone, so publicly cacheable. */
@Controller('search')
@Public()
@UseInterceptors(PublicCacheInterceptor)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiDoc({
    summary: 'Mencari lesson yang sudah terbit',
    status: 200,
    response: searchResponseSchema,
    errors: ['bad_request'],
  })
  search(
    @Query(new ZodPipe(searchQuerySchema, 'bad_request')) query: SearchQuery,
  ): Promise<SearchResponse> {
    return this.searchService.search(query);
  }
}
