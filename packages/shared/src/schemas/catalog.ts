import { z } from 'zod';

// Public catalog (API_SPECIFICATION.md §4.3). Only published content; no per-user fields
// (progress comes from /me/progress), so these responses can be cached publicly.

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;

/** URL slug: lowercase letters, digits and dashes, ≤ 80 chars (DB CHECK, DATABASE_DESIGN §3.4). */
export const slugSchema = z
  .string()
  .min(1)
  .max(80, { error: 'Slug maksimal 80 karakter' })
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    error: 'Slug hanya boleh huruf kecil, angka, dan tanda -',
  });

export const categorySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  orderIndex: z.number().int(),
});
export type Category = z.infer<typeof categorySchema>;

export const categoryListResponseSchema = z.object({ items: z.array(categorySchema) });
export type CategoryListResponse = z.infer<typeof categoryListResponseSchema>;

export const seriesSummarySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  difficulty: z.enum(DIFFICULTIES),
  /** Published lessons only. */
  lessonCount: z.number().int().min(0),
  category: z.object({ slug: z.string(), name: z.string() }),
});
export type SeriesSummary = z.infer<typeof seriesSummarySchema>;

export const seriesListResponseSchema = z.object({ items: z.array(seriesSummarySchema) });
export type SeriesListResponse = z.infer<typeof seriesListResponseSchema>;

/** GET /series query; unknown parameters are rejected (400 bad_request). */
export const seriesListQuerySchema = z.strictObject({ category: slugSchema.optional() });
export type SeriesListQuery = z.infer<typeof seriesListQuerySchema>;

export const lessonSummarySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  orderIndex: z.number().int(),
  estimatedMinutes: z.number().int(),
});
export type LessonSummary = z.infer<typeof lessonSummarySchema>;

export const seriesDetailSchema = seriesSummarySchema.extend({
  descriptionMd: z.string().nullable(),
  lessons: z.array(lessonSummarySchema),
});
export type SeriesDetail = z.infer<typeof seriesDetailSchema>;

export const lessonLinkSchema = z.object({ slug: z.string(), title: z.string() });
export type LessonLink = z.infer<typeof lessonLinkSchema>;

export const publicVisualizationSchema = z.object({
  id: z.uuid(),
  visualizerType: z.string(),
  visualizerVersion: z.number().int(),
  title: z.string().nullable(),
  /** JSON from the database, validated against the plugin's configSchema when written. */
  config: z.unknown(),
});
export type PublicVisualization = z.infer<typeof publicVisualizationSchema>;

/** GET /series/{seriesSlug}/lessons/{lessonSlug}. */
export const lessonDetailSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  contentMd: z.string(),
  estimatedMinutes: z.number().int(),
  series: z.object({ slug: z.string(), title: z.string() }),
  /** In orderIndex order. */
  visualizations: z.array(publicVisualizationSchema),
  /** Neighbouring published lessons of the same series. */
  prev: lessonLinkSchema.nullable(),
  next: lessonLinkSchema.nullable(),
});
export type LessonDetail = z.infer<typeof lessonDetailSchema>;
