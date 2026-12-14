import { z } from 'zod';

// The only web module allowed to read process.env (CLAUDE.md §4, DEPLOYMENT_GUIDE.md §3).
// Server-side only: never import from client components.

const MIN_SECRET_LENGTH = 32;
const DEVELOPMENT_REVALIDATE_SECRET = 'development-only-revalidate-secret-not-for-production';

const httpUrl = z
  .url()
  .refine((value) => URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol), {
    message: 'must use http:// or https://',
  });

const origin = httpUrl.refine((value) => URL.canParse(value) && new URL(value).origin === value, {
  message: 'must be an origin without path or trailing slash',
});

const booleanFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

/** Raw shape of every variable the web app reads. Exported so tests can compare it with .env.example. */
export const webEnvShape = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ORIGIN: origin,
  API_INTERNAL_URL: httpUrl,
  CDN_BASE_URL: origin,
  PYODIDE_VERSION: z.string().regex(/^\d+\.\d+\.\d+$/, 'must be an exact version, e.g. 314.0.8'),
  REVALIDATE_SECRET: z.string().optional(),
  SENTRY_DSN_WEB: z.url().optional(),
  FEATURE_TELEMETRY: booleanFlag,
  CSP_REPORT_ONLY: booleanFlag,
  /** /dev/* fixture pages in a production build (E2E); development always has them. */
  FEATURE_DEV_PAGES: booleanFlag,
};

export const webEnvSchema = z
  .object(webEnvShape)
  .superRefine((env, ctx) => {
    const secret = env.REVALIDATE_SECRET;
    if (secret === undefined && env.NODE_ENV === 'development') return;
    if (secret === undefined) {
      ctx.addIssue({ code: 'custom', path: ['REVALIDATE_SECRET'], message: 'is required' });
    } else if (env.NODE_ENV === 'production' && secret.length < MIN_SECRET_LENGTH) {
      ctx.addIssue({
        code: 'custom',
        path: ['REVALIDATE_SECRET'],
        message: `must be at least ${MIN_SECRET_LENGTH} characters in production`,
      });
    }
  })
  .transform((env) => ({
    ...env,
    REVALIDATE_SECRET: env.REVALIDATE_SECRET ?? DEVELOPMENT_REVALIDATE_SECRET,
  }));

export type WebEnv = z.output<typeof webEnvSchema>;

export class EnvValidationError extends Error {
  override name = 'EnvValidationError';
}

/** Validates raw variables. Empty strings count as unset. Messages name variables, never values. */
export function parseWebEnv(raw: Readonly<Record<string, string | undefined>>): WebEnv {
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));
  const result = webEnvSchema.safeParse(cleaned);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new EnvValidationError(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

let cached: WebEnv | undefined;

/** /dev/* pages: development, test, or a production build that opts in (E2E). */
export function devPagesEnabled(env: WebEnv = getEnv()): boolean {
  return env.NODE_ENV !== 'production' || env.FEATURE_DEV_PAGES;
}

/** Validated env, parsed on first use (at server start via instrumentation.ts, not at build time). */
export function getEnv(): WebEnv {
  cached ??= parseWebEnv(process.env);
  return cached;
}
