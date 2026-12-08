import { z } from 'zod';

// The only module allowed to read process.env (CLAUDE.md §4, DEPLOYMENT_GUIDE.md §3).

const MIN_SECRET_LENGTH = 32;

/** Development-only fallbacks for secrets. Never used when NODE_ENV is test or production. */
const DEVELOPMENT_SECRETS = {
  SESSION_SECRET: 'development-only-session-secret-not-for-production',
  CSRF_SECRET: 'development-only-csrf-secret-not-for-production',
  REVALIDATE_SECRET: 'development-only-revalidate-secret-not-for-production',
} as const;

const SECRET_KEYS = Object.keys(DEVELOPMENT_SECRETS) as (keyof typeof DEVELOPMENT_SECRETS)[];

const CIDR = /^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$|^[0-9a-fA-F:]+\/\d{1,3}$/;

const urlWithProtocol = (protocols: string[]) =>
  z.url().refine((value) => URL.canParse(value) && protocols.includes(new URL(value).protocol), {
    message: `must use ${protocols.map((p) => `${p}//`).join(' or ')}`,
  });

const booleanFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

/** Raw shape of every variable the API reads. Exported so tests can compare it with .env.example. */
export const apiEnvShape = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  APP_ORIGIN: urlWithProtocol(['http:', 'https:']).refine(
    (value) => URL.canParse(value) && new URL(value).origin === value,
    {
      message: 'must be an origin without path or trailing slash',
    },
  ),
  DATABASE_URL: urlWithProtocol(['postgres:', 'postgresql:']),
  /** Connections per api process (pg pool `max`). */
  DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(10),
  REDIS_URL: urlWithProtocol(['redis:', 'rediss:']),
  SESSION_SECRET: z.string().optional(),
  CSRF_SECRET: z.string().optional(),
  REVALIDATE_SECRET: z.string().optional(),
  /** How the api reaches the web server for on-demand revalidation (§4.6); unset: skipped. */
  WEB_INTERNAL_URL: urlWithProtocol(['http:', 'https:']).optional(),
  MAIL_PROVIDER: z.enum(['resend', 'ses', 'smtp']),
  MAIL_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().min(3),
  /** SMTP server for MAIL_PROVIDER=smtp (development and local-prod: Mailpit). */
  SMTP_URL: urlWithProtocol(['smtp:', 'smtps:']).optional(),
  SENTRY_DSN_API: z.url().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Release identifier in logs and Sentry; the Docker image sets it to the git SHA. */
  APP_VERSION: z.string().min(1).default('dev'),
  FEATURE_HIBP_CHECK: booleanFlag,
  FEATURE_TELEMETRY: booleanFlag,
  TRUSTED_PROXY_CIDRS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((cidr) => cidr.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().regex(CIDR, 'must be a comma-separated list of CIDRs'))),
};

export const apiEnvSchema = z
  .object(apiEnvShape)
  .superRefine((env, ctx) => {
    for (const key of SECRET_KEYS) {
      const value = env[key];
      if (value === undefined && env.NODE_ENV === 'development') continue;
      if (value === undefined) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'is required' });
      } else if (env.NODE_ENV === 'production' && value.length < MIN_SECRET_LENGTH) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `must be at least ${MIN_SECRET_LENGTH} characters in production`,
        });
      }
    }
    if (env.MAIL_PROVIDER === 'ses') {
      // Deferred with the cloud setup (TASKS.md Appendix C); fail at boot, not at first email.
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_PROVIDER'],
        message: 'ses is not supported yet; use resend or smtp',
      });
    }
    if (env.MAIL_PROVIDER === 'smtp' && !env.SMTP_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message: 'is required when MAIL_PROVIDER is smtp',
      });
    }
    if (env.MAIL_PROVIDER !== 'smtp' && !env.MAIL_API_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_API_KEY'],
        message: `is required when MAIL_PROVIDER is ${env.MAIL_PROVIDER}`,
      });
    }
  })
  .transform((env) => ({
    ...env,
    SESSION_SECRET: env.SESSION_SECRET ?? DEVELOPMENT_SECRETS.SESSION_SECRET,
    CSRF_SECRET: env.CSRF_SECRET ?? DEVELOPMENT_SECRETS.CSRF_SECRET,
    REVALIDATE_SECRET: env.REVALIDATE_SECRET ?? DEVELOPMENT_SECRETS.REVALIDATE_SECRET,
  }));

export type Env = z.output<typeof apiEnvSchema>;

export class EnvValidationError extends Error {
  override name = 'EnvValidationError';
}

type RawEnv = Readonly<Record<string, string | undefined>>;

/** Validates raw variables. Empty strings count as unset. Messages name variables, never values. */
export function parseEnv(raw: RawEnv): Env {
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));
  const result = apiEnvSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new EnvValidationError(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

export function loadEnv(): Env {
  return parseEnv(process.env);
}
