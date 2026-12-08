import { Injectable } from '@nestjs/common';
import { type LessonDetail, lessonDetailSchema, type LessonLink } from '@whipl/shared';
import { z } from 'zod';

import { AppError } from '../../common/errors/app-error.js';
import { CacheService } from '../../infra/cache/cache.service.js';
import { LessonsRepository } from './lessons.repository.js';

/**
 * Redis key of a public lesson. The route only knows slugs, so the key uses them rather than
 * the id of SYSTEM_ARCHITECTURE.md §8 (see TASKS.md "Temuan"); writers invalidate it by slug.
 */
export const lessonKey = (seriesSlug: string, lessonSlug: string): string =>
  `lesson:${seriesSlug}:${lessonSlug}`;

/** A cached "not published" result, so unknown slugs do not hit the database every time. */
const lessonEntrySchema = z.object({ lesson: lessonDetailSchema.nullable() });

const link = (row: { slug: string; title: string } | undefined): LessonLink | null =>
  row === undefined ? null : { slug: row.slug, title: row.title };

@Injectable()
export class LessonsService {
  constructor(
    private readonly lessons: LessonsRepository,
    private readonly cache: CacheService,
  ) {}

  /** 404 unless the lesson and its series are published. */
  async getPublished(seriesSlug: string, lessonSlug: string): Promise<LessonDetail> {
    const { lesson } = await this.cache.getOrLoad(
      lessonKey(seriesSlug, lessonSlug),
      lessonEntrySchema,
      async () => {
        const row = await this.lessons.findPublished(seriesSlug, lessonSlug);
        if (row === null) return { lesson: null };
        const links = await this.lessons.listPublishedLinks(row.seriesId);
        const at = links.findIndex((l) => l.slug === row.slug);
        const { orderIndex: _order, seriesId: _series, ...fields } = row;
        return { lesson: { ...fields, prev: link(links[at - 1]), next: link(links[at + 1]) } };
      },
    );
    if (lesson === null) throw new AppError('not_found', { detail: 'Lesson tidak ditemukan.' });
    return lesson;
  }
}
