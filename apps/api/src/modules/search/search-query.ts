import type { Highlight } from '@whipl/shared';

/** Words used for a query; more are ignored (keeps the tsquery small). */
export const MAX_TERMS = 8;

/**
 * Builds a `to_tsquery('simple', …)` string from user input: only runs of letters and digits
 * survive, so no tsquery operator (`&`, `|`, `!`, `:*`, quotes, parentheses) can reach
 * PostgreSQL. Every word must match and the last one also as a prefix ("eros" → erosi).
 * null when nothing searchable is left.
 */
export function toTsQuery(q: string): string | null {
  const terms = (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).slice(0, MAX_TERMS);
  if (terms.length === 0) return null;
  return terms.map((term, i) => (i === terms.length - 1 ? `${term}:*` : term)).join(' & ');
}

/** ts_headline markers: control characters, removed from the source text beforehand. */
export const START = '\u0002';
export const STOP = '\u0003';

/** Splits a headline with START/STOP markers into plain text and highlight offsets. */
export function parseHeadline(headline: string): { snippet: string; highlights: Highlight[] } {
  let snippet = '';
  const highlights: Highlight[] = [];
  let start: number | null = null;
  for (const char of headline) {
    if (char === START) {
      start = snippet.length;
    } else if (char === STOP) {
      if (start !== null && snippet.length > start) highlights.push({ start, end: snippet.length });
      start = null;
    } else {
      snippet += char;
    }
  }
  return { snippet, highlights };
}
