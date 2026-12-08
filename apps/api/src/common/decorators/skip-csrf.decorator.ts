import { SetMetadata } from '@nestjs/common';

export const SKIP_CSRF_KEY = 'skipCsrf';

/**
 * Exempts a write route from CsrfGuard. Only for routes a browser calls without custom
 * headers and that change no user data (API_SPECIFICATION.md §1: `/telemetry/*`).
 */
export const SkipCsrf = () => SetMetadata(SKIP_CSRF_KEY, true);
