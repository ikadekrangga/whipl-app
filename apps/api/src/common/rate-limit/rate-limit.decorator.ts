import type { RateLimitKeyFn } from './rate-limit.keys.js';
import type { RateLimitRule } from './rate-limit.service.js';

export const RATE_LIMIT_KEY = 'whipl:rateLimit';

export interface RateLimitOptions extends RateLimitRule {
  keyFn: RateLimitKeyFn;
}

/**
 * Limits every request to a route: `@RateLimit('register', 5, HOUR_MS, byIp)`. Counted by
 * RateLimitGuard before the handler runs; over the limit → 429 with Retry-After.
 * The decorator can be repeated for several limits (e.g. per email and per IP).
 */
export function RateLimit(
  scope: string,
  limit: number,
  windowMs: number,
  keyFn: RateLimitKeyFn,
): MethodDecorator {
  return (_target, _propertyKey, descriptor) => {
    const handler = descriptor.value as object;
    const existing =
      (Reflect.getMetadata(RATE_LIMIT_KEY, handler) as RateLimitOptions[] | undefined) ?? [];
    Reflect.defineMetadata(
      RATE_LIMIT_KEY,
      [...existing, { scope, limit, windowMs, keyFn }],
      handler,
    );
  };
}
