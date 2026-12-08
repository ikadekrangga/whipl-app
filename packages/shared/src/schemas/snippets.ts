import { z } from 'zod';

import { SNIPPET_MAX_CHARS, SNIPPET_TITLE_MAX_CHARS } from '../limits.js';

// Saved Playground snippets (API_SPECIFICATION.md §4.4, PRD FR-07).

const title = z
  .string()
  .trim()
  .min(1, { error: 'Judul wajib diisi' })
  .max(SNIPPET_TITLE_MAX_CHARS, { error: `Maksimal ${SNIPPET_TITLE_MAX_CHARS} karakter` });
const code = z
  .string()
  .max(SNIPPET_MAX_CHARS, { error: `Kode maksimal ${SNIPPET_MAX_CHARS} karakter` });

export const snippetCreateSchema = z.strictObject({
  title,
  code,
  lessonId: z.uuid().nullable().optional(),
});
export type SnippetCreate = z.infer<typeof snippetCreateSchema>;

export const snippetUpdateSchema = z
  .strictObject({ title, code })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { error: 'Tidak ada field yang diubah' });
export type SnippetUpdate = z.infer<typeof snippetUpdateSchema>;

export const snippetSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  code: z.string(),
  lessonId: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Snippet = z.infer<typeof snippetSchema>;

/** List items carry no code. */
export const snippetSummarySchema = snippetSchema.omit({ code: true, createdAt: true });
export type SnippetSummary = z.infer<typeof snippetSummarySchema>;

export const snippetListQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  /** Opaque, from the previous page's nextCursor. */
  cursor: z.string().min(1).max(200).optional(),
});
export type SnippetListQuery = z.infer<typeof snippetListQuerySchema>;

export const snippetPageSchema = z.object({
  /** Most recently updated first. */
  items: z.array(snippetSummarySchema),
  nextCursor: z.string().nullable(),
});
export type SnippetPage = z.infer<typeof snippetPageSchema>;

/** Optional `Idempotency-Key` header of POST /me/snippets: printable ASCII, no spaces. */
export const idempotencyKeySchema = z
  .string()
  .regex(/^[\x21-\x7e]{1,100}$/, { error: 'Idempotency-Key tidak valid' });
