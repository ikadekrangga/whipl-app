import { type NextRequest, NextResponse } from 'next/server';

import { loginHref } from './lib/routes';

// Next.js 16 Proxy (formerly middleware). UX only: sends visitors without a session cookie
// from private pages to the login page. Every authorization decision stays in the API
// (SECURITY_GUIDELINES.md §5). The per-request CSP nonce is added in T11.2.

/** Session cookie names of the API (`__Host-` prefix in production). */
const SESSION_COOKIES = ['__Host-whipl_sid', 'whipl_sid'];

export function proxy(request: NextRequest): NextResponse {
  if (SESSION_COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(loginHref(`${pathname}${search}`), request.url));
}

// Must stay in sync with PRIVATE_PATH_PREFIXES (lib/routes.ts); matchers must be literals.
export const config = {
  matcher: ['/me', '/me/:path*', '/studio', '/studio/:path*'],
};
