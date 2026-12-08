import { z } from 'zod';

// Full-text search over published lessons (API_SPECIFICATION.md §4.2, PRD FR-10).

export const searchQuerySchema = z.strictObject({
  q: z
    .string()
    .trim()
    .min(2, { error: 'Minimal 2 karakter' })
    .max(100, { error: 'Maksimal 100 karakter' }),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

/** A matched range of `snippet`, as UTF-16 offsets (JavaScript string indexes), end exclusive. */
export const highlightSchema = z.object({
  start: z.number().int().min(0),
  end: z.number().int().min(0),
});
export type Highlight = z.infer<typeof highlightSchema>;

export const searchResultSchema = z.object({
  lessonSlug: z.string(),
  seriesSlug: z.string(),
  title: z.string(),
  /** Plain text from the lesson content (no HTML): render it as text. */
  snippet: z.string(),
  highlights: z.array(highlightSchema),
});
export type SearchResult = z.infer<typeof searchResultSchema>;

export const searchResponseSchema = z.object({ items: z.array(searchResultSchema) });
export type SearchResponse = z.infer<typeof searchResponseSchema>;
