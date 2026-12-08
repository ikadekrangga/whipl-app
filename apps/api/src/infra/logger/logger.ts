import { type DestinationStream, type Logger, pino } from 'pino';

import type { Env } from '../config/env.schema.js';

/** Keys that must never reach the logs (SECURITY_GUIDELINES.md §12). */
const SENSITIVE_KEYS = [
  'password',
  'newPassword',
  'currentPassword',
  'token',
  'cookie',
  'authorization',
  'x-csrf-token',
  'code',
];

/** Redacted at the top level and up to four levels deep (e.g. req.body.user.password). */
const MAX_DEPTH = 4;

export const REDACT_PATHS = SENSITIVE_KEYS.flatMap((key) => {
  const identifier = /^[A-Za-z_$][\w$]*$/.test(key);
  return Array.from({ length: MAX_DEPTH + 1 }, (_, depth) => {
    const prefix = Array.from({ length: depth }, () => '*').join('.');
    if (!identifier) return `${prefix}["${key}"]`;
    return prefix ? `${prefix}.${key}` : key;
  });
});

export type { Logger };

/**
 * JSON logger (SYSTEM_ARCHITECTURE.md §9.1). Error codes are logged as `errorCode`
 * because `code` is redacted (it may be a one-time code).
 */
export function createLogger(env: Env, destination?: DestinationStream): Logger {
  const options = {
    level: env.LOG_LEVEL,
    base: { service: 'api', env: env.NODE_ENV, version: env.APP_VERSION },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label: string) => ({ level: label }) },
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
  };
  return destination ? pino(options, destination) : pino(options);
}
