import { EnvValidationError, getEnv } from './lib/env';

/** Runs once when the Next.js server starts: fail fast on invalid configuration. */
export function register(): void {
  try {
    getEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      // Next.js only logs errors thrown here and keeps serving; exit instead. Values are never printed.
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
