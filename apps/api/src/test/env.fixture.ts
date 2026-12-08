import { type Env, parseEnv } from '../infra/config/env.schema.js';

/** A complete, valid raw environment for NODE_ENV=test. Values are test-only placeholders. */
export const rawTestEnv = {
  NODE_ENV: 'test',
  APP_ORIGIN: 'https://whipl.test',
  // Port 1 refuses connections at once: unit tests run without a database.
  DATABASE_URL: 'postgresql://whipl_app:test@127.0.0.1:1/whipl',
  // Port 1 refuses connections at once: unit tests run without Redis.
  REDIS_URL: 'redis://127.0.0.1:1',
  SESSION_SECRET: 't'.repeat(32),
  CSRF_SECRET: 'u'.repeat(32),
  REVALIDATE_SECRET: 'v'.repeat(32),
  MAIL_PROVIDER: 'smtp',
  MAIL_FROM: 'Whipl <noreply@whipl.test>',
  // Port 1 refuses connections at once: unit tests send no email.
  SMTP_URL: 'smtp://127.0.0.1:1',
} as const satisfies Record<string, string>;

export const testEnv: Env = parseEnv(rawTestEnv);
