import { createHash } from 'node:crypto';

import { emailSchema } from '@whipl/shared';
import type { FastifyRequest } from 'fastify';

/** Builds the counter key for a request; null skips the limit for that request. */
export type RateLimitKeyFn = (request: FastifyRequest) => string | null;

/** Emails never appear in Redis keys as plain text. */
export function hashEmail(email: string): string {
  return createHash('sha256').update(email).digest('hex').slice(0, 32);
}

/** Client IP: `request.ip` honours X-Forwarded-For only from TRUSTED_PROXY_CIDRS. */
export const byIp: RateLimitKeyFn = (request) => request.ip;

/** Signed-in user; anonymous requests are not counted here. */
export const byUser: RateLimitKeyFn = (request) => request.session.userId;

/** Normalised email from the JSON body plus IP; requests without a valid email fall back to IP. */
export const byEmailAndIp: RateLimitKeyFn = (request) => {
  const body = request.body as { email?: unknown } | undefined;
  const email = emailSchema.safeParse(body?.email);
  return email.success ? `${hashEmail(email.data)}:${request.ip}` : request.ip;
};
