import { Injectable } from '@nestjs/common';
import {
  type CategoryListResponse,
  type SeriesDetail,
  seriesDetailSchema,
  type SeriesListResponse,
  seriesListResponseSchema,
  type SeriesSummary,
} from '@whipl/shared';
import { z } from 'zod';

import { AppError } from '../../common/errors/app-error.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import { CategoryRepository } from './category.repository.js';
import { type SeriesSummaryRow, SeriesRepository } from './series.repository.js';

/** Redis keys (SYSTEM_ARCHITECTURE.md §8). */
export const CATALOG_KEYS = {
  seriesList: 'catalog:series:list',
  series: (slug: string) => `catalog:series:${slug}`,
};

const toSummary = ({ _count, ...row }: SeriesSummaryRow): SeriesSummary => ({
  ...row,
  lessonCount: _count.lessons,
});

/** A cached "not published" result, so unknown slugs do not hit the database every time. */
const seriesEntrySchema = z.object({ series: seriesDetailSchema.nullable() });

@Injectable()
export class CatalogService {
  constructor(
    private readonly categories: CategoryRepository,
    private readonly series: SeriesRepository,
    private readonly cache: CacheService,
  ) {}

  async listCategories(): Promise<CategoryListResponse> {
    const items = await this.categories.listAll();
    return {
      items: items.map(({ id, slug, name, description, orderIndex }) => ({
        id,
        slug,
        name,
        description,
        orderIndex,
      })),
    };
  }

  /** All published series (cached once), optionally filtered by category slug. */
  async listSeries(categorySlug?: string): Promise<SeriesListResponse> {
    const all = await this.cache.getOrLoad(
      CATALOG_KEYS.seriesList,
      seriesListResponseSchema,
      async () => ({ items: (await this.series.listPublished()).map(toSummary) }),
    );
    if (categorySlug === undefined) return all;
    return { items: all.items.filter((s) => s.category.slug === categorySlug) };
  }

  /** 404 when the series does not exist or is not published. */
  async getSeries(slug: string): Promise<SeriesDetail> {
    const { series } = await this.cache.getOrLoad(
      CATALOG_KEYS.series(slug),
      seriesEntrySchema,
      async () => {
        const row = await this.series.findPublished(slug);
        return {
          series:
            row === null
              ? null
              : { ...toSummary(row), descriptionMd: row.descriptionMd, lessons: row.lessons },
        };
      },
    );
    if (series === null) throw new AppError('not_found', { detail: 'Series tidak ditemukan.' });
    return series;
  }
}
