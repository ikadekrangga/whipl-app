const PROBE_ORIGIN = 'http://whipl.invalid';

/**
 * Where to go after login: `next` only when it is a path on this site, otherwise `/`.
 * Blocks open redirects such as `https://evil.com`, `//evil.com` and `/\evil.com`.
 */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return fallback;
  // Browsers treat a backslash like a slash, and drop tabs and newlines from URLs.
  if (/[\\\t\n\r]/.test(next)) return fallback;
  if (!URL.canParse(next, PROBE_ORIGIN)) return fallback;
  const url = new URL(next, PROBE_ORIGIN);
  if (url.origin !== PROBE_ORIGIN) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
