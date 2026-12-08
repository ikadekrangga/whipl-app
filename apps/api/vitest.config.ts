import { defineConfig } from 'vitest/config';

// `pnpm test` runs both projects. Integration tests need PostgreSQL: Testcontainers
// locally (Docker), or the database given in TEST_DATABASE_* (CI service container).
export default defineConfig({
  test: {
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.spec.ts'] } },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['test/**/*.int-spec.ts'],
          globalSetup: ['test/setup/db.ts'],
          setupFiles: ['test/setup/reset.ts'],
          // One database for all files: run files one at a time, truncate before each file.
          fileParallelism: false,
          hookTimeout: 180_000,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
