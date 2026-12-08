import { z } from 'zod';

import { DIFFICULTIES, slugSchema } from './catalog.js';

// CMS for categories, series and lessons (API_SPECIFICATION.md §4.5). Bodies are strict: an
// unknown field is a 422, so a client cannot set status, version or ids it does not own.

export const CONTENT_STATUSES = ['draft', 'published', 'archived'] as const;

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: 'Wajib diisi' })
    .max(max, { error: `Maksimal ${max} karakter` });
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Maksimal ${max} karakter` })
    .nullable();
const orderIndex = z.number().int().min(0).max(10_000);

/** Optimistic locking: the version the client edited (DATABASE_DESIGN.md §3.5). */
export const versionSchema = z.number().int().min(1);
export const versionBodySchema = z.strictObject({ version: versionSchema });
export type VersionBody = z.infer<typeof versionBodySchema>;

// --- Categories ---------------------------------------------------------------

// Update schemas start from the fields without defaults: a default inside .partial() would
// still fill in, so a PATCH of one field would reset the others.
const categoryFields = z.strictObject({
  slug: slugSchema,
  name: text(100),
  description: optionalText(500),
  orderIndex,
});

export const categoryCreateSchema = categoryFields.extend({
  description: optionalText(500).optional(),
  orderIndex: orderIndex.default(0),
});
export type CategoryCreate = z.infer<typeof categoryCreateSchema>;

export const categoryUpdateSchema = categoryFields
  .partial()
  .refine((body) => Object.keys(body).length > 0, { error: 'Tidak ada field yang diubah' });
export type CategoryUpdate = z.infer<typeof categoryUpdateSchema>;

export const adminCategorySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  orderIndex: z.number().int(),
  seriesCount: z.number().int().min(0),
});
export type AdminCategory = z.infer<typeof adminCategorySchema>;
export const adminCategoryListSchema = z.object({ items: z.array(adminCategorySchema) });

// --- Series -------------------------------------------------------------------

const seriesFields = z.strictObject({
  categoryId: z.uuid(),
  slug: slugSchema,
  title: text(150),
  summary: optionalText(300),
  descriptionMd: optionalText(20_000),
  difficulty: z.enum(DIFFICULTIES),
  orderIndex,
});

export const seriesCreateSchema = seriesFields.extend({
  summary: optionalText(300).optional(),
  descriptionMd: optionalText(20_000).optional(),
  difficulty: z.enum(DIFFICULTIES).default('beginner'),
  orderIndex: orderIndex.default(0),
});
export type SeriesCreate = z.infer<typeof seriesCreateSchema>;

export const seriesUpdateSchema = seriesFields
  .partial()
  .extend({ version: versionSchema })
  .refine((body) => Object.keys(body).length > 1, { error: 'Tidak ada field yang diubah' });
export type SeriesUpdate = z.infer<typeof seriesUpdateSchema>;

export const adminSeriesListQuerySchema = z.strictObject({
  status: z.enum(CONTENT_STATUSES).optional(),
  categoryId: z.uuid().optional(),
  /** Opaque: the id of the last item of the previous page. */
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type AdminSeriesListQuery = z.infer<typeof adminSeriesListQuerySchema>;

export const adminSeriesSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  descriptionMd: z.string().nullable(),
  difficulty: z.enum(DIFFICULTIES),
  orderIndex: z.number().int(),
  status: z.enum(CONTENT_STATUSES),
  version: z.number().int(),
  publishedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
});
export type AdminSeries = z.infer<typeof adminSeriesSchema>;

export const adminSeriesPageSchema = z.object({
  items: z.array(adminSeriesSchema),
  nextCursor: z.uuid().nullable(),
});
export type AdminSeriesPage = z.infer<typeof adminSeriesPageSchema>;

export const adminLessonItemSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  status: z.enum(CONTENT_STATUSES),
  orderIndex: z.number().int(),
  version: z.number().int(),
});
export type AdminLessonItem = z.infer<typeof adminLessonItemSchema>;

export const adminSeriesDetailSchema = adminSeriesSchema.extend({
  /** Every lesson, all statuses, in order. */
  lessons: z.array(adminLessonItemSchema),
});
export type AdminSeriesDetail = z.infer<typeof adminSeriesDetailSchema>;

export const reorderLessonsSchema = z.strictObject({
  /** Every lesson of the series, in the new order. */
  lessonIds: z
    .array(z.uuid())
    .min(1)
    .max(500)
    .refine((ids) => new Set(ids).size === ids.length, { error: 'lessonIds tidak boleh duplikat' }),
});
export type ReorderLessons = z.infer<typeof reorderLessonsSchema>;

// --- Lessons ------------------------------------------------------------------

export const LESSON_CONTENT_MAX = 100_000;

const contentMd = z
  .string()
  .max(LESSON_CONTENT_MAX, { error: `Maksimal ${LESSON_CONTENT_MAX} karakter` });
const estimatedMinutes = z.number().int().min(1).max(240);

const lessonFields = z.strictObject({
  slug: slugSchema,
  title: text(150),
  summary: optionalText(300),
  contentMd,
  estimatedMinutes,
});

export const lessonCreateSchema = lessonFields.extend({
  seriesId: z.uuid(),
  summary: optionalText(300).optional(),
  contentMd: contentMd.default(''),
  estimatedMinutes: estimatedMinutes.default(10),
});
export type LessonCreate = z.infer<typeof lessonCreateSchema>;

export const lessonUpdateSchema = lessonFields
  .partial()
  .extend({ version: versionSchema })
  .refine((body) => Object.keys(body).length > 1, { error: 'Tidak ada field yang diubah' });
export type LessonUpdate = z.infer<typeof lessonUpdateSchema>;

export const adminVisualizationSchema = z.object({
  id: z.uuid(),
  visualizerType: z.string(),
  visualizerVersion: z.number().int(),
  title: z.string().nullable(),
  config: z.unknown(),
  orderIndex: z.number().int(),
});
export type AdminVisualization = z.infer<typeof adminVisualizationSchema>;

export const adminLessonSchema = z.object({
  id: z.uuid(),
  seriesId: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  contentMd: z.string(),
  estimatedMinutes: z.number().int(),
  orderIndex: z.number().int(),
  status: z.enum(CONTENT_STATUSES),
  version: z.number().int(),
  publishedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime(),
  visualizations: z.array(adminVisualizationSchema),
});
export type AdminLesson = z.infer<typeof adminLessonSchema>;

// --- Visualizations -----------------------------------------------------------

/** DATABASE_DESIGN.md: visualizations.config is at most 32 KB. */
export const VISUALIZATION_CONFIG_MAX_BYTES = 32_768;

/** UTF-8 size of a string (no TextEncoder: shared has neither DOM nor Node typings). */
function utf8Bytes(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

const configSchema = z
  .unknown()
  .refine((config) => config !== undefined, { error: 'Wajib diisi' })
  .refine(
    (config) =>
      config === undefined || utf8Bytes(JSON.stringify(config)) <= VISUALIZATION_CONFIG_MAX_BYTES,
    {
      error: `Config maksimal ${VISUALIZATION_CONFIG_MAX_BYTES / 1024} KB`,
    },
  );

/** The config itself is checked against the plugin's configSchema by the API. */
export const visualizationCreateSchema = z.strictObject({
  visualizerType: z.string().min(1).max(100),
  title: optionalText(150).optional(),
  config: configSchema,
  /** Omitted: after the last visualization of the lesson. */
  orderIndex: orderIndex.optional(),
});
export type VisualizationCreate = z.infer<typeof visualizationCreateSchema>;

/** The type cannot change: delete and create instead. */
export const visualizationUpdateSchema = z
  .strictObject({ title: optionalText(150), config: configSchema, orderIndex })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { error: 'Tidak ada field yang diubah' });
export type VisualizationUpdate = z.infer<typeof visualizationUpdateSchema>;

export const visualizerTypeSchema = z.object({
  type: z.string(),
  version: z.number().int(),
  title: z.string(),
  configJsonSchema: z.record(z.string(), z.unknown()),
  defaultConfig: z.unknown(),
});
export type VisualizerType = z.infer<typeof visualizerTypeSchema>;
export const visualizerTypeListSchema = z.object({ items: z.array(visualizerTypeSchema) });
export type VisualizerTypeList = z.infer<typeof visualizerTypeListSchema>;
