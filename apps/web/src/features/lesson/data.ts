import { type LessonDetail, lessonDetailSchema, slugSchema } from '@whipl/shared';
import { cache } from 'react';

import { ApiError } from '../../lib/api-error';
import { cacheTags, serverFetch } from '../../lib/server-fetch';

// Server Components only: a published lesson, the same for every visitor (no progress).

/** A published lesson, or null when there is none (unknown slug, draft, archived). */
export const getLesson = cache(
  async (seriesSlug: string, lessonSlug: string): Promise<LessonDetail | null> => {
    if (!slugSchema.safeParse(seriesSlug).success || !slugSchema.safeParse(lessonSlug).success) {
      return null;
    }
    try {
      return await serverFetch(`/series/${seriesSlug}/lessons/${lessonSlug}`, {
        schema: lessonDetailSchema,
        // The lesson's id is only known from the answer, so its series' tag covers it: the API
        // sends that tag for every change in the series (content, order, prev/next titles).
        tags: [cacheTags.series(seriesSlug)],
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
);
