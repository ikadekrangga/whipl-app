import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

import { defineConfig, devices } from '@playwright/test';

// DEVELOPMENT_GUIDELINES.md §5: E2E in tests/e2e on Chromium, Firefox and WebKit, through the
// real stack: an HTTPS Nginx (infra/nginx/e2e.conf, same-origin /api/v1) in front of web and
// API, with PostgreSQL, Redis and Mailpit behind them. HTTPS because the session cookie is
// always Secure and WebKit drops Secure cookies from http://localhost.
//
// Locally: `pnpm dev:infra`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm build`, `pnpm e2e:proxy`, then
// `pnpm test:e2e`; the built API, worker and web are started here with APP_ORIGIN set to the
// proxy. CI does the same (.github/workflows/ci.yml, job e2e). E2E_BASE_URL targets another
// running stack (e.g. local-prod) without starting anything.
const env = process.env;
const ci = env['CI'] === 'true';
const external = env['E2E_BASE_URL'];
// 127.0.0.1, not localhost: browsers differ in trying ::1 first, and the proxy is IPv4 only.
const baseURL = external ?? 'https://127.0.0.1:8443';
const apiPort = env['PORT'] ?? '4000';

/** Mailpit's HTTP API, where the tests read the emails the API sends. */
export const mailpitUrl = env['E2E_MAILPIT_URL'] ?? 'http://localhost:8025';

/** Password of the seeded dev users (pnpm db:seed): the job's env in CI, .env locally. */
export const seedPassword =
  env['SEED_DEFAULT_PASSWORD'] ??
  (existsSync('.env')
    ? parseEnv(readFileSync('.env', 'utf8'))['SEED_DEFAULT_PASSWORD']
    : undefined);

// The apps' own configuration (.env locally, the job's env in CI), with the proxy as origin:
// the API checks Origin against APP_ORIGIN and builds the reset links from it.
const serverEnv = {
  ...Object.fromEntries(
    Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined),
  ),
  APP_ORIGIN: baseURL,
  CDN_BASE_URL: baseURL,
  // The player E2E runs on the /dev/player fixtures of the production build.
  FEATURE_DEV_PAGES: 'true',
  // Publishing revalidates the web pages (API_SPECIFICATION.md §4.6): the API calls the web
  // server directly, with a secret both share (random per run unless one is configured).
  WEB_INTERNAL_URL: env['WEB_INTERNAL_URL'] || 'http://localhost:3000',
  REVALIDATE_SECRET: env['REVALIDATE_SECRET'] || randomBytes(32).toString('hex'),
};

const perfTests = /\.perf\.spec\.ts$/;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  // Longer than the 5 s after which the proxy retries a lost connection (infra/nginx/e2e.conf).
  expect: { timeout: 10_000 },
  reporter: ci ? [['github'], ['html', { open: 'never' }]] : 'list',
  // The local proxy's certificate is self-signed.
  use: { baseURL, trace: 'retain-on-failure', ignoreHTTPSErrors: external === undefined },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: perfTests },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        // Firefox revalidates a stale page in the background with a document request, which
        // Playwright takes for a navigation and then waits for until the test times out.
        launchOptions: {
          firefoxUserPrefs: { 'network.http.stale_while_revalidate.enabled': false },
        },
      },
      testIgnore: perfTests,
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: perfTests },
    // Timing tests run last and alone, so other tests do not compete for the CPU.
    {
      name: 'chromium-perf',
      use: { ...devices['Desktop Chrome'] },
      testMatch: perfTests,
      dependencies: ['chromium', 'firefox', 'webkit'],
      fullyParallel: false,
    },
  ],
  ...(external === undefined
    ? {
        // Ports as infra/nginx/e2e.conf expects them: web on 3000, API on 4000.
        webServer: [
          {
            command: 'pnpm --filter @whipl/api start',
            url: `http://localhost:${apiPort}/api/v1/health/ready`,
            reuseExistingServer: !ci,
            timeout: 120_000,
            env: serverEnv,
          },
          {
            // Sends the queued emails (BullMQ); it has no port, so wait for its start line.
            command: 'pnpm --filter @whipl/api start:worker',
            wait: { stdout: /worker started/ },
            timeout: 120_000,
            env: serverEnv,
          },
          {
            command: 'pnpm --filter @whipl/web start',
            url: 'http://localhost:3000/api/health',
            reuseExistingServer: !ci,
            timeout: 120_000,
            env: serverEnv,
          },
        ],
      }
    : {}),
});
