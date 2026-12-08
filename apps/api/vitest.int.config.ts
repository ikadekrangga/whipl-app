import { defineConfig } from 'vitest/config';

// Integration tests (*.int-spec.ts) need Docker (Testcontainers). Run with `pnpm test:int`.
export default defineConfig({
  test: { include: ['src/**/*.int-spec.ts'], hookTimeout: 180_000, testTimeout: 30_000 },
});
