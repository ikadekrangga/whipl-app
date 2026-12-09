import { defineConfig, devices } from '@playwright/test';

// DEVELOPMENT_GUIDELINES.md §5: E2E in tests/e2e on Chromium, Firefox and WebKit.
// E2E_BASE_URL points the tests at a running stack (Compose); without it they start the built
// web app (`pnpm build` first) on E2E_PORT with throwaway test configuration.
const env = process.env;
const port = Number(env['E2E_PORT'] ?? 3100);
const external = env['E2E_BASE_URL'];
const baseURL = external ?? `http://127.0.0.1:${port}`;
const ci = env['CI'] === 'true';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  ...(external === undefined
    ? {
        webServer: {
          command: `pnpm --filter @whipl/web exec next start --port ${port}`,
          url: `${baseURL}/api/health`,
          reuseExistingServer: !ci,
          timeout: 120_000,
          env: {
            // Test-only values; the pages under test call no other service.
            APP_ORIGIN: baseURL,
            API_INTERNAL_URL: `${baseURL}/api-unused`,
            CDN_BASE_URL: baseURL,
            PYODIDE_VERSION: '0.0.0',
            REVALIDATE_SECRET: 'e2e-only-revalidate-secret-0123456789abcdef',
          },
        },
      }
    : {}),
});
