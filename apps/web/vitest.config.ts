import { defineConfig } from 'vitest/config';

// DEVELOPMENT_GUIDELINES.md §5: component tests (*.test.tsx) with Testing Library; web
// coverage ≥ 60%. Routes are covered by Playwright (tests/e2e), so they are left out here.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.{spec,test}.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
    coverage: {
      enabled: true,
      provider: 'v8',
      include: [
        'src/components/**/*.tsx',
        'src/features/**/*.{ts,tsx}',
        'src/lib/**/*.ts',
        'src/stores/**/*.ts',
        'src/proxy.ts',
      ],
      exclude: ['src/**/*.{spec,test}.{ts,tsx}'],
      thresholds: { lines: 60, functions: 60, branches: 60, statements: 60 },
    },
  },
});
