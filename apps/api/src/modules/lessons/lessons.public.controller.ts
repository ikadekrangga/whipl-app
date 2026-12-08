import { Controller, Get, Param, UseInterceptors } from '@nestjs/common';
import { type LessonDetail, lessonDetailSchema, slugSchema } from '@whipl/shared';

import { Public } from '../../common/decorators/public.decorator.js';
import { AppError } from '../../common/errors/app-error.js';
import { PublicCacheInterceptor } from '../../common/http/public-cache.interceptor.js';
import { ApiDoc } from '../../common/openapi/api-doc.decorator.js';
import { LessonsService } from './lessons.service.js';

/** API_SPECIFICATION.md §4.3: the public lesson page data. */
@Controller('series/:seriesSlug/lessons')
@Public()
@UseInterceptors(PublicCacheInterceptor)
export class LessonsPublicController {
  constructor(private readonly lessons: LessonsService) {}

  @Get(':lessonSlug')
  @ApiDoc({
    summary: 'Lesson yang sudah terbit beserta visualization dan prev/next',
    status: 200,
    response: lessonDetailSchema,
    errors: ['not_found'],
  })
  lesson(
    @Param('seriesSlug') seriesSlug: string,
    @Param('lessonSlug') lessonSlug: string,
  ): Promise<LessonDetail> {
    // Malformed slugs cannot exist: 404 without touching the cache or the database.
    if (!slugSchema.safeParse(seriesSlug).success || !slugSchema.safeParse(lessonSlug).success) {
      throw new AppError('not_found', { detail: 'Lesson tidak ditemukan.' });
    }
    return this.lessons.getPublished(seriesSlug, lessonSlug);
  }
}
