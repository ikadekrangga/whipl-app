import { AppError } from '../errors/app-error.js';

/** Position after the last item of a page sorted by (`at` DESC, `id` DESC). */
export interface Cursor {
  at: Date;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Opaque to clients (API_SPECIFICATION.md §1): base64url of `<iso time>|<id>`. */
export function encodeCursor({ at, id }: Cursor): string {
  return Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');
}

/** 400 bad_request for anything encodeCursor did not produce. */
export function decodeCursor(cursor: string): Cursor {
  const [iso, id, ...rest] = Buffer.from(cursor, 'base64url').toString().split('|');
  const at = new Date(iso ?? '');
  if (rest.length > 0 || id === undefined || !UUID.test(id) || Number.isNaN(at.getTime())) {
    throw new AppError('bad_request', { detail: 'Cursor tidak valid.' });
  }
  return { at, id };
}

/** Rows fetched with `take: limit + 1` → one page and the cursor of the next one. */
export function toPage<R, I>(
  rows: R[],
  limit: number,
  cursorOf: (row: R) => Cursor,
  map: (row: R) => I,
): { items: I[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items: items.map(map),
    nextCursor: rows.length > limit && last !== undefined ? encodeCursor(cursorOf(last)) : null,
  };
}
