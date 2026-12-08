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

function bodyEmail(request: FastifyRequest): string | null {
  const body = request.body as { email?: unknown } | undefined;
  const email = emailSchema.safeParse(body?.email);
  return email.success ? hashEmail(email.data) : null;
}

/** Normalised email from the JSON body (from any IP); requests without one fall back to IP. */
export const byEmail: RateLimitKeyFn = (request) => bodyEmail(request) ?? request.ip;

/** Normalised email from the JSON body plus IP; requests without a valid email fall back to IP. */
export const byEmailAndIp: RateLimitKeyFn = (request) => {
  const email = bodyEmail(request);
  return email === null ? request.ip : `${email}:${request.ip}`;
};
