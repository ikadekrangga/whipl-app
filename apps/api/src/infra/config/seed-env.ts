import { z } from 'zod';

import { EnvValidationError } from './env.schema.js';

/** Environment of the seed scripts (prisma/seed.ts, prisma/seed-large.ts). */
export const seedEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// URL'),
    /** Password of the dev users; not needed in production, where they are not created. */
    SEED_DEFAULT_PASSWORD: z.string().min(10, 'must be at least 10 characters').optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production' && env.SEED_DEFAULT_PASSWORD === undefined) {
      ctx.addIssue({ code: 'custom', path: ['SEED_DEFAULT_PASSWORD'], message: 'is required' });
    }
  });

export type SeedEnv = z.infer<typeof seedEnvSchema>;

export function parseSeedEnv(raw: Record<string, string | undefined>): SeedEnv {
  const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== ''));
  const result = seedEnvSchema.safeParse(cleaned);
  if (!result.success) {
    // Names and messages only, never values (they include a password and a DB URL).
    const lines = result.error.issues.map(
      (issue) => `  - ${issue.path.join('.')}: ${issue.message}`,
    );
    throw new EnvValidationError(`Invalid seed configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}

/** Reads the seed environment from process.env (config modules are the only readers). */
export function loadSeedEnv(): SeedEnv {
  return parseSeedEnv(process.env);
}

/** Environment of one-off database scripts (create-admin): only the connection. */
export const scriptEnvSchema = z.object({
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// URL'),
});

/** Reads DATABASE_URL from process.env; the message never contains the value. */
export function loadScriptEnv(): z.infer<typeof scriptEnvSchema> {
  const result = scriptEnvSchema.safeParse(process.env);
  if (!result.success) {
    throw new EnvValidationError(
      'Invalid configuration:\n  - DATABASE_URL: must be a postgres:// URL',
    );
  }
  return result.data;
}
