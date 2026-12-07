/** Runs once when the Next.js server starts: fail fast on invalid configuration. */
export async function register(): Promise<void> {
  // NEXT_RUNTIME is inlined by Next.js at build time, so the Edge bundle drops this branch.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateEnvOrExit } = await import('./lib/validate-env');
    validateEnvOrExit();
  }
}
