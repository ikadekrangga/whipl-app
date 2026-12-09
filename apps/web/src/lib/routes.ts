// Routes the data layer needs to know about (PRD.md §9 sitemap).

export const LOGIN_PATH = '/login';

/** Pages that need a session; a 401 there sends the visitor to the login page. */
export const PRIVATE_PATH_PREFIXES = ['/me', '/studio'] as const;

export function isPrivatePath(path: string): boolean {
  const pathname = path.split(/[?#]/, 1)[0] ?? '';
  return PRIVATE_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Login URL that returns to `next` afterwards; the login page accepts only internal paths. */
export function loginHref(next: string): string {
  return `${LOGIN_PATH}?next=${encodeURIComponent(next)}`;
}
