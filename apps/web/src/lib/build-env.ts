// NODE_ENV is inlined at build time by Next.js (and set by Vitest), so this is safe in client
// code. Runtime configuration lives in env.ts (server) and the /runtime-config route (browser).
export const isProduction = process.env.NODE_ENV === 'production';

/** True while `next build` prerenders pages, when the API may not be running (CI, Docker image). */
export const isBuildPhase = (): boolean => process.env['NEXT_PHASE'] === 'phase-production-build';
