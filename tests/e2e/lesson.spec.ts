import { type APIRequest, type APIRequestContext, expect, type Page, test } from '@playwright/test';

import { apiWrite, loginAs } from './support/api';
import { blockingViolations } from './support/axe';
import { e2eSeries, ensureLesson, ensureSeries, setStatus } from './support/content';

// T8.4: the lesson page (US-02, US-11 AC1) and on-demand revalidation after publishing.

const erosion = '/series/morphological-image-processing/erosi';

const xss = {
  slug: 'konten-berbahaya',
  title: 'Lesson uji XSS',
  // US-02 AC2, plus the payloads of the MarkdownRenderer unit tests.
  contentMd: [
    'Teks sebelum.',
    '<script>window.__xss = "script"</script>',
    '<img src="x" onerror="window.__xss = \'onerror\'">',
    '<iframe src="javascript:window.__xss = \'iframe\'"></iframe>',
    "[klik di sini](javascript:window.__xss='link')",
    'Teks sesudah.',
  ].join('\n\n'),
};

/** The seeded author, in a request context of its own (the page stays a visitor). */
async function asAuthor(
  playwright: { request: APIRequest },
  baseURL: string | undefined,
): Promise<APIRequestContext> {
  const author = await playwright.request.newContext({
    ignoreHTTPSErrors: true,
    ...(baseURL === undefined ? {} : { baseURL }),
  });
  await loginAs(author, 'author');
  return author;
}

/** The e2e series, published with the given lessons published too. */
async function publishedLessons(
  author: APIRequestContext,
  project: string,
  lessons: Parameters<typeof ensureLesson>[2][],
): Promise<string[]> {
  const series = await ensureSeries(author, project);
  const ids: string[] = [];
  for (const input of lessons) {
    const lesson = await ensureLesson(author, series.id, input);
    await setStatus(author, 'lessons', lesson.id, 'publish');
    ids.push(lesson.id);
  }
  await setStatus(author, 'series', series.id, 'publish');
  return ids;
}

/** A page that was rendered before the content existed may need a moment to refresh. */
async function openFresh(page: Page, path: string): Promise<void> {
  await expect(async () => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
  }).toPass({ timeout: 20_000 });
}

test('US-02 AC1: a published lesson shows its title, content and visualizer with HTTP 200', async ({
  page,
}) => {
  const response = await page.goto(erosion);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Erosi · Whipl');
  await expect(page.getByRole('heading', { level: 1, name: 'Erosi' })).toBeVisible();
  const article = page.getByRole('article');
  await expect(article.getByText(/objek menyusut sekitar setengah ukuran SE/)).toBeVisible();
  // Formulas are rendered on the server: display math, with MathML for screen readers.
  await expect(article.locator('.katex-display').first()).toBeVisible();
  await expect(article.locator('math').first()).toBeAttached();

  const visualizers = page.getByRole('region', { name: 'Visualizer' });
  const player = visualizers.getByRole('region', { name: /Erosi dengan SE kotak 3×3/ });
  await expect(player).toHaveAttribute('data-ready', 'true');
  await expect(
    visualizers.getByRole('region', { name: /Erosi dengan SE silang 3×3/ }),
  ).toBeVisible();
  await player.getByRole('button', { name: 'Maju satu langkah' }).click();
  await expect(player.getByText(/^Langkah 1 dari \d+$/)).toBeVisible();

  const others = page.getByRole('navigation', { name: 'Lesson lain di series ini' });
  await expect(others.getByRole('link', { name: /Sebelumnya\s*Citra biner/ })).toBeVisible();
  await others.getByRole('link', { name: /Berikutnya\s*Dilasi/ }).click();
  await expect(page).toHaveURL('/series/morphological-image-processing/dilasi');
  await expect(page.getByRole('heading', { level: 1, name: 'Dilasi' })).toBeVisible();
});

test('US-02 AC2: script in lesson content never runs', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  const author = await asAuthor(playwright, baseURL);
  await publishedLessons(author, `${browserName}-xss`, [xss]);
  await author.dispose();

  page.on('dialog', (dialog) => {
    throw new Error(`unexpected dialog: ${dialog.message()}`);
  });
  await openFresh(page, `/series/${e2eSeries(`${browserName}-xss`).slug}/${xss.slug}`);
  const article = page.getByRole('article');
  await expect(article.getByText('Teks sesudah.')).toBeVisible();
  // The rest of the page still works (hydrated), so a script would have had its chance.
  await expect(page.getByRole('link', { name: 'Masuk untuk menandai selesai' })).toBeVisible();
  expect(await page.evaluate(() => (window as { __xss?: unknown }).__xss)).toBeUndefined();
  await expect(article.locator('script, iframe, img, [onerror]')).toHaveCount(0);
  const link = article.getByRole('link', { name: 'klik di sini' });
  if ((await link.count()) > 0) expect(await link.getAttribute('href')).not.toMatch(/script/i);
});

test('US-02 AC3: an unknown lesson or series is a 404 with the Whipl 404 page', async ({
  page,
}) => {
  for (const path of [
    '/series/morphological-image-processing/tidak-ada',
    '/series/tidak-ada/erosi',
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole('heading', { name: 'Halaman tidak ditemukan' })).toBeVisible();
  }
});

test('US-11 AC1: playing to the end starts the lesson, "Tandai selesai" completes it', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  // In the browser's own series: the projects share the seeded learner.
  const series = e2eSeries(`${browserName}-progress`);
  const input = {
    slug: 'tandai-selesai',
    title: `Lesson uji progress ${browserName}`,
    contentMd: 'Jalankan visualizer sampai akhir, lalu tandai selesai.',
    visualizer: true,
  };
  const author = await asAuthor(playwright, baseURL);
  const [lessonId] = await publishedLessons(author, `${browserName}-progress`, [input]);
  await author.dispose();

  await loginAs(page.request, 'learner');
  expect((await apiWrite(page.request, 'DELETE', `/me/progress/${lessonId}`)).ok()).toBe(true);
  const progressOf = async () =>
    (
      (await (await page.request.get('/api/v1/me/progress')).json()) as {
        lessons: { lessonId: string; status: string }[];
      }
    ).lessons.find((item) => item.lessonId === lessonId)?.status;

  await openFresh(page, `/series/${series.slug}/${input.slug}`);
  const player = page.getByRole('region', { name: /Erosi uji/ });
  await expect(player).toHaveAttribute('data-ready', 'true');
  const started = page.waitForResponse(
    (r) => r.url().endsWith(`/me/progress/${lessonId}`) && r.request().method() === 'PUT',
  );
  await player.getByRole('button', { name: 'Ke langkah terakhir' }).click();
  expect((await started).status()).toBe(200);
  expect(await progressOf()).toBe('in_progress');

  const completed = page.waitForResponse(
    (r) => r.url().endsWith(`/me/progress/${lessonId}`) && r.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: 'Tandai selesai' }).click();
  expect((await completed).status()).toBe(200);
  await expect(page.getByText('Lesson ini sudah selesai')).toBeVisible();
  expect(await progressOf()).toBe('completed');

  // The series page counts it.
  await page.goto(`/series/${series.slug}`);
  const item = page
    .getByRole('region', { name: 'Daftar lesson' })
    .getByRole('listitem')
    .filter({ hasText: input.title });
  await expect(item.getByText('selesai', { exact: true })).toBeVisible();
});

test('publishing a lesson in the API shows it on the site within 60 s', async ({
  page,
  playwright,
  baseURL,
  browserName,
}) => {
  test.setTimeout(120_000);
  const author = await asAuthor(playwright, baseURL);
  // A published series to publish into.
  const key = `${browserName}-publish`;
  await publishedLessons(author, key, [
    { slug: 'pembuka', title: 'Lesson pembuka', contentMd: 'Lesson pertama.' },
  ]);
  const series = await ensureSeries(author, key);
  const { slug: seriesSlug } = e2eSeries(key);
  const slug = `terbit-${Date.now()}`;
  // Unique per run: earlier runs leave archived lessons with their own titles.
  const title = `Lesson terbit ${slug}`;
  const lesson = await ensureLesson(author, series.id, {
    slug,
    title,
    contentMd: 'Isi lesson yang baru terbit.',
  });
  const path = `/series/${seriesSlug}/${slug}`;

  // Both pages are rendered (and cached) before the lesson is public.
  expect((await page.goto(path))?.status()).toBe(404);
  await page.goto(`/series/${seriesSlug}`);
  await expect(page.getByText(title)).toHaveCount(0);

  await setStatus(author, 'lessons', lesson.id, 'publish');
  const published = Date.now();
  await expect(async () => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByText('Isi lesson yang baru terbit.')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 60_000, intervals: [1000] });
  await expect(async () => {
    await page.goto(`/series/${seriesSlug}`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 60_000 - (Date.now() - published), intervals: [1000] });

  // Keep the series tidy for the next run.
  await setStatus(author, 'lessons', lesson.id, 'archive');
  await author.dispose();
});

test('the revalidation route is not reachable from outside', async ({ request }) => {
  const response = await request.post('/api/revalidate', {
    data: { tags: ['catalog'], paths: [] },
    headers: { 'x-revalidate-secret': 'guess' },
  });
  expect(response.status()).toBe(404);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the lesson text and its formulas are readable', async ({ page }) => {
    expect((await page.goto(erosion))?.status()).toBe(200);
    await expect(page.getByText(/objek menyusut sekitar setengah ukuran SE/)).toBeVisible();
    await expect(page.locator('.katex-display').first()).toBeVisible();
    // Playwright turns scripting off in DevTools, so the page does not render <noscript>; a
    // browser without JavaScript shows it.
    expect(await page.locator('noscript').evaluate((node) => node.textContent)).toContain(
      'Visualizer membutuhkan JavaScript. Materi di halaman ini tetap bisa dibaca.',
    );
  });
});

test('the lesson page fits a 360 px screen, visualizer below the text', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(erosion);
  const player = page.getByRole('region', { name: /Erosi dengan SE kotak 3×3/ });
  await expect(player).toHaveAttribute('data-ready', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  const text = await page.getByRole('article').boundingBox();
  const visualizer = await player.boundingBox();
  expect(visualizer?.y ?? 0).toBeGreaterThan((text?.y ?? 0) + (text?.height ?? 0) - 1);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: lesson page (${scheme}) has no serious or critical violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(erosion);
    await expect(page.getByRole('region', { name: /Erosi dengan SE kotak 3×3/ })).toHaveAttribute(
      'data-ready',
      'true',
    );
    expect(await blockingViolations(page)).toEqual([]);
  });
}
