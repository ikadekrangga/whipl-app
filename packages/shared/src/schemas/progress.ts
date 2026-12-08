import { z } from 'zod';

// Learning progress (API_SPECIFICATION.md §4.4, DATABASE_DESIGN.md §3.8). not_started has no row.

export const PROGRESS_STATUSES = ['in_progress', 'completed'] as const;
export type ProgressStatus = (typeof PROGRESS_STATUSES)[number];

export const progressUpdateSchema = z.strictObject({ status: z.enum(PROGRESS_STATUSES) });
export type ProgressUpdate = z.infer<typeof progressUpdateSchema>;

export const lessonProgressSchema = z.object({
  lessonId: z.uuid(),
  status: z.enum(PROGRESS_STATUSES),
  completedAt: z.iso.datetime().nullable(),
});
export type LessonProgress = z.infer<typeof lessonProgressSchema>;

export const seriesProgressSchema = z.object({
  seriesId: z.uuid(),
  /** Published lessons the user completed. */
  completed: z.number().int().min(0),
  /** Published lessons of the series. */
  total: z.number().int().min(0),
});
export type SeriesProgress = z.infer<typeof seriesProgressSchema>;

export const progressOverviewSchema = z.object({
  /** Most recently updated first (dashboard "continue learning"). */
  lessons: z.array(lessonProgressSchema),
  /** Series the user has progress in. */
  series: z.array(seriesProgressSchema),
});
export type ProgressOverview = z.infer<typeof progressOverviewSchema>;
