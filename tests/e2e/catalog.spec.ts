import { expect, type Page, test } from '@playwright/test';

import { apiWrite, loginAs } from './support/api';
import { blockingViolations } from './support/axe';

// T8.3: the public catalog on the seeded content (US-01 AC1, AC2).

const seededSeries = [
  'Array & Loop Fundamentals',
  'Konvolusi & Filter',
  'Morphological Image Processing',
  'Segmentasi Citra',
];
const s3 = 'morphological-image-processing';
const draft = { slug: 'e2e-draft', title: 'Series draft E2E' };

/** A build without an API starts with a placeholder that refreshes itself; wait it out. */
async function openCatalog(page: Page): Promise<void> {
  await page.goto('/series');
  await expect(page.getByRole('heading', { level: 1, name: 'Semua series' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Pemrograman Dasar' })).toBeVisible({
    timeout: 20_000,
  });
}

test('US-01 AC1: the 4 published series have a card, the draft does not', async ({
  page,
  playwright,
  baseURL,
}) => {
  // The author works in a separate session; the visitor stays signed out.
  const author = await playwright.request.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL === undefined ? {} : { baseURL }),
  });
  await loginAs(author, 'author');
  const { items } = (await (await author.get('/api/v1/admin/categories')).json()) as {
    items: { id: string; slug: string }[];
  };
  const category = items.find(({ slug }) => slug === 'pemrograman-dasar');
  const created = await apiWrite(author, 'POST', '/admin/series', {
    ...draft,
    categoryId: category?.id,
  });
  // 409: another browser (or an earlier run) already made it.
  expect([201, 409]).toContain(created.status());
  await author.dispose();

  await openCatalog(page);
  const cards = page
    .getByRole('region', { name: /^(Pemrograman Dasar|Pengolahan Citra Digital)$/ })
    .getByRole('listitem');
  await expect(cards).toHaveCount(4);
  for (const title of seededSeries) {
    await expect(cards.getByRole('link', { name: title })).toBeVisible();
  }
  await expect(page.getByText(draft.title)).toHaveCount(0);

  // Not rendered before, so this is the API's answer rather than a cached page.
  const response = await page.goto(`/series/${draft.slug}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('US-01 AC2: 2 of 5 completed lessons of S3 show as 40%', async ({ page }) => {
  await loginAs(page.request, 'learner');
  const series = (await (await page.request.get(`/api/v1/series/${s3}`)).json()) as {
    lessons: { id: string }[];
  };
  expect(series.lessons).toHaveLength(5);
  // Every browser writes the same state, so running side by side is fine.
  for (const [i, { id }] of series.lessons.entries()) {
    const response =
      i < 2
        ? await apiWrite(page.request, 'PUT', `/me/progress/${id}`, { status: 'completed' })
        : await apiWrite(page.request, 'DELETE', `/me/progress/${id}`);
    expect(response.ok()).toBe(true);
  }

  await openCatalog(page);
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: 'Morphological Image Processing' }) });
  await expect(card.getByText('40%', { exact: true })).toBeVisible();

  await card.getByRole('link').click();
  await expect(page).toHaveURL(`/series/${s3}`);
  const lessons = page.getByRole('region', { name: 'Daftar lesson' }).getByRole('listitem');
  await expect(lessons).toHaveCount(5);
  await expect(lessons.getByText('selesai', { exact: true })).toHaveCount(2);
});

test('progress appears without moving the page (CLS 0)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'The Layout Instability API is Chromium-only');
  await loginAs(page.request, 'learner');
  await page.addInitScript(() => {
    const target = window as unknown as { cls: number };
    target.cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        target.cls += (entry as unknown as { value: number }).value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  // Let the page settle first, then deliver the progress.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/v1/me/progress', async (route) => {
    await held;
    await route.fulfill({
      json: {
        lessons: [],
        series: (
          (await (await page.request.get('/api/v1/series')).json()) as { items: { id: string }[] }
        ).items.map(({ id }) => ({ seriesId: id, completed: 1, total: 4 })),
      },
    });
  });
  const requested = page.waitForRequest('**/api/v1/me/progress');
  await openCatalog(page);
  // The header shows the user's name by now; only the progress is still missing.
  await requested;
  await expect(page.getByRole('button', { name: 'Learner Dev' })).toBeVisible();
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => (window as unknown as { cls: number }).cls);
  release();
  await expect(page.getByText('25%').first()).toBeVisible();
  const after = await page.evaluate(() => (window as unknown as { cls: number }).cls);
  expect(after - before).toBe(0);
});

test('the home page leads to a category, and titles and sharing data are set', async ({ page }) => {
  await openCatalog(page);
  await page.goto('/');
  await page
    .getByRole('region', { name: 'Mulai dari mana?' })
    .getByRole('link', { name: 'Pengolahan Citra Digital' })
    .click({ timeout: 20_000 });
  await expect(page).toHaveURL('/series#pengolahan-citra-digital');

  await page.goto(`/series/${s3}`);
  await expect(page).toHaveTitle('Morphological Image Processing · Whipl');
  const og = (property: string) => page.locator(`meta[property="og:${property}"]`);
  await expect(og('title')).toHaveAttribute('content', 'Morphological Image Processing');
  await expect(og('description')).toHaveAttribute('content', /.+/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
});

test('shared caches and browsers keep catalog pages only briefly', async ({ request }) => {
  for (const path of ['/', '/series', `/series/${s3}`]) {
    expect((await request.get(path)).headers()['cache-control']).toBe(
      'public, s-maxage=60, stale-while-revalidate=600',
    );
  }
});

test('sitemap.xml and robots.txt use the public origin', async ({ request, baseURL }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/', '/series', `/series/${s3}`]) {
    expect(sitemap).toContain(`<loc>${baseURL}${path}</loc>`);
  }
  expect(sitemap).not.toContain(draft.slug);
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain(`Sitemap: ${baseURL}/sitemap.xml`);
  expect(robots).toContain('Disallow: /studio');
});

for (const scheme of ['light', 'dark'] as const) {
  for (const path of ['/series', `/series/${s3}`]) {
    test(`axe: ${path} (${scheme}) has no serious or critical violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openCatalog(page);
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await blockingViolations(page)).toEqual([]);
    });
  }
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  // No loading.tsx above these pages: it would hide the prerendered content until hydration.
  test('the catalog is readable', async ({ page }) => {
    await expect(async () => {
      await page.goto('/series');
      await expect(page.getByRole('link', { name: 'Konvolusi & Filter' })).toBeVisible({
        timeout: 1000,
      });
    }).toPass({ timeout: 20_000 });
  });
});
