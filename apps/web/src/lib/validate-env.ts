import { EnvValidationError, getEnv } from './env';

/** Validates the env at server start and exits on failure. Node.js runtime only. */
export function validateEnvOrExit(): void {
  try {
    getEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      // Next.js only logs errors thrown from register() and keeps serving; exit instead.
      // The message names variables only, never values.
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
