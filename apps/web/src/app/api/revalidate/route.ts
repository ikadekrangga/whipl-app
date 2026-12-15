import { revalidateRequestSchema } from '@whipl/shared';
import { revalidatePath, revalidateTag } from 'next/cache';

import { getEnv } from '../../../lib/env';
import { secretMatches } from '../../../lib/secret';

// On-demand revalidation, called by the API after content changes (API_SPECIFICATION.md §4.6).
// Nginx answers 404 for this path from outside; only the API reaches it on the internal network.

export const dynamic = 'force-dynamic';

const SECRET_HEADER = 'x-revalidate-secret';

function problem(status: number, code: string, title: string): Response {
  return Response.json(
    { type: 'about:blank', title, status, code },
    { status, headers: { 'content-type': 'application/problem+json' } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const secret = request.headers.get(SECRET_HEADER);
  if (secret === null || !secretMatches(secret, getEnv().REVALIDATE_SECRET)) {
    return problem(401, 'unauthenticated', 'Unauthenticated');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return problem(400, 'bad_request', 'Bad request');
  }
  const parsed = revalidateRequestSchema.safeParse(body);
  if (!parsed.success) return problem(422, 'validation_failed', 'Validation failed');

  // expire 0: the next visit renders fresh content, instead of serving the old page once more.
  for (const tag of parsed.data.tags) revalidateTag(tag, { expire: 0 });
  for (const path of parsed.data.paths) revalidatePath(path);
  return Response.json({ revalidated: true });
}
