import { defineConfig } from 'vitest/config';

// DEVELOPMENT_GUIDELINES.md: coverage ≥ 90% for this package, enforced by `pnpm test` (CI).
export default defineConfig({
  test: {
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/**/*.fixture.ts', 'src/cli/bin.ts'],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
