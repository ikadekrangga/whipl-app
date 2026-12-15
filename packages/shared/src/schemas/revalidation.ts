import { z } from 'zod';

// On-demand revalidation of the public pages (API_SPECIFICATION.md §4.6): the API sends it to
// the web server's internal POST /api/revalidate after content changes.

const slug = '[a-z0-9]+(?:-[a-z0-9]+)*';
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Data cache tags: `catalog`, `series:<slug>`, `lesson:<id>`. */
export const revalidateTagSchema = z
  .string()
  .regex(new RegExp(`^(?:catalog|series:${slug}|lesson:${uuid})$`), 'unknown cache tag');

/** Public catalog pages: /series, /series/<slug>, /series/<slug>/<lesson slug>. */
export const revalidatePathSchema = z
  .string()
  .regex(new RegExp(`^/series(?:/${slug}){0,2}$`), 'not a catalog path');

export const revalidateRequestSchema = z.strictObject({
  tags: z.array(revalidateTagSchema).max(100),
  paths: z.array(revalidatePathSchema).max(100),
});
export type RevalidateRequest = z.infer<typeof revalidateRequestSchema>;
