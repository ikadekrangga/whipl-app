import { Injectable } from '@nestjs/common';

import { CacheService } from '../../infra/cache/cache.service.js';
import { RevalidationService } from '../revalidation/revalidation.service.js';
import { CATALOG_KEYS } from './catalog.service.js';

/**
 * Runs after a CMS write has committed (never inside the transaction): drops the Redis
 * entries the change affects and asks the web server to revalidate its pages.
 */
@Injectable()
export class ContentInvalidation {
  constructor(
    private readonly cache: CacheService,
    private readonly revalidation: RevalidationService,
  ) {}

  /** Every series entry embeds its category's name. */
  async categoriesChanged(): Promise<void> {
    await this.cache.invalidatePattern('catalog:series:*');
    this.revalidation.trigger({ tags: ['catalog'], paths: ['/series'] });
  }

  /**
   * A series or one of its lessons changed: the list (lesson counts), the series detail and
   * every lesson page of the series (they show the series title and their prev/next).
   */
  async seriesChanged(seriesSlugs: string[], lessonIds: string[] = []): Promise<void> {
    const slugs = [...new Set(seriesSlugs)];
    await this.cache.invalidate(CATALOG_KEYS.seriesList, ...slugs.map(CATALOG_KEYS.series));
    for (const slug of slugs) await this.cache.invalidatePattern(`lesson:${slug}:*`);
    this.revalidation.trigger({
      tags: [
        'catalog',
        ...slugs.map((s) => `series:${s}`),
        ...lessonIds.map((id) => `lesson:${id}`),
      ],
      paths: ['/series', ...slugs.map((s) => `/series/${s}`)],
    });
  }
}
