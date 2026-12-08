import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import {
  type CategoryListResponse,
  categoryListResponseSchema,
  type SeriesDetail,
  seriesDetailSchema,
  type SeriesListQuery,
  seriesListQuerySchema,
  type SeriesListResponse,
  seriesListResponseSchema,
  slugSchema,
} from '@whipl/shared';

import { Public } from '../../common/decorators/public.decorator.js';
import { AppError } from '../../common/errors/app-error.js';
import { PublicCacheInterceptor } from '../../common/http/public-cache.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { ZodPipe } from '../../common/validation/zod.pipe.js';
import { CatalogService } from './catalog.service.js';

/** API_SPECIFICATION.md §4.3. Same response for everyone: publicly cacheable, with ETag. */
@Controller()
@Public()
@UseInterceptors(PublicCacheInterceptor)
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('categories')
  @ApiDoc({ summary: 'Daftar kategori', status: 200, response: categoryListResponseSchema })
  categories(): Promise<CategoryListResponse> {
    return this.catalog.listCategories();
  }

  @Get('series')
  @ApiDoc({
    summary: 'Daftar series yang sudah terbit, opsional per kategori',
    status: 200,
    response: seriesListResponseSchema,
    errors: ['bad_request'],
  })
  series(
    @Query(new ZodPipe(seriesListQuerySchema, 'bad_request')) query: SeriesListQuery,
  ): Promise<SeriesListResponse> {
    return this.catalog.listSeries(query.category);
  }

  @Get('series/:seriesSlug')
  @ApiDoc({
    summary: 'Detail series beserta daftar lesson yang sudah terbit',
    status: 200,
    response: seriesDetailSchema,
    errors: ['not_found'],
  })
  seriesDetail(@Param('seriesSlug') slug: string): Promise<SeriesDetail> {
    // A malformed slug cannot exist: 404 without touching the cache or the database.
    if (!slugSchema.safeParse(slug).success) {
      throw new AppError('not_found', { detail: 'Series tidak ditemukan.' });
    }
    return this.catalog.getSeries(slug);
  }
}
