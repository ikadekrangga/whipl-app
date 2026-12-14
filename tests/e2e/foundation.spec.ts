import { expect, type Page, test } from '@playwright/test';

import { blockingViolations } from './support/axe';

// T7.1: accessibility (axe, WCAG 2.2 AA), keyboard navigation and the system colour scheme.

const pages = [
  { name: 'beranda', path: '/', status: 200 },
  { name: '404', path: '/halaman-yang-tidak-ada', status: 404 },
] as const;

/** Accessible label of the focused element, as a user tabbing through would meet it. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? '';
  });

for (const scheme of ['light', 'dark'] as const) {
  for (const { name, path, status } of pages) {
    test(`axe: ${name} (${scheme}) has no serious or critical violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      const response = await page.goto(path);
      expect(response?.status()).toBe(status);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await blockingViolations(page)).toEqual([]);
    });
  }
}

test('dark mode follows prefers-color-scheme', async ({ page }) => {
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  expect(await ground()).toBe('rgb(238, 240, 243)');
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await ground()).toBe('rgb(15, 17, 20)');
});

test('keyboard: skip link first, then the whole navigation in order', async ({
  page,
  browserName,
}) => {
  // Tab order is a browser setting in WebKit (Safari reaches links only with Option+Tab, and
  // Playwright's WebKit for Windows does not move focus on Tab at all), so the order is
  // checked in Chromium and Firefox. The menu test below covers WebKit's keyboard handling.
  test.skip(browserName === 'webkit', 'Tab key focus order is not emulated in WebKit');
  const tab = 'Tab';
  await page.goto('/');
  // The account link appears once the session check answered (a visitor here).
  await expect(page.getByRole('link', { name: 'Masuk' })).toBeVisible();
  const stops: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    await page.keyboard.press(tab);
    stops.push(await focused(page));
  }
  expect(stops).toEqual([
    'Lewati ke konten utama',
    'Whipl, ke beranda',
    'Beranda',
    'Series',
    'Tentang',
    'Masuk',
    'Lihat semua series',
  ]);
  // The catalog's links in between depend on its content; the footer follows them.
  await page.getByRole('main').getByRole('link').last().focus();
  for (const name of ['Tentang', 'Privasi', 'Ketentuan']) {
    await page.keyboard.press(tab);
    expect(await focused(page)).toBe(name);
  }

  // The skip link moves focus to the main content.
  await page.goto('/');
  await page.keyboard.press(tab);
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();

  // A navigation link opens its page from the keyboard.
  await page
    .getByRole('navigation', { name: 'Navigasi utama' })
    .getByRole('link', { name: 'Tentang' })
    .focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tentang Whipl' })).toBeVisible();
});

test('keyboard on a phone-sized screen: the menu button opens the navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const openHome = async () => {
    await page.goto('/');
    // The session check runs after hydration; before that the menu button does not answer.
    await expect(page.getByRole('link', { name: 'Masuk' })).toBeVisible();
  };
  await openHome();
  const menu = page.getByRole('button', { name: 'Buka menu' });
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  // Arrow keys reach every item. Browsers differ in whether the menu or its first item takes
  // focus on open, so press Arrow Down until "Tentang" is focused.
  const about = page.getByRole('menuitem', { name: 'Tentang' });
  for (let i = 0; i < 3 && !(await about.evaluate((el) => el === document.activeElement)); i += 1) {
    await page.keyboard.press('ArrowDown');
  }
  await expect(about).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/about$/);

  await openHome();
  await menu.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(menu).toBeFocused();
});

for (const [path, title] of [
  ['/about', 'Tentang Whipl'],
  ['/privacy', 'Kebijakan Privasi'],
  ['/terms', 'Ketentuan Layanan'],
] as const) {
  test(`${path} renders with its title`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page).toHaveTitle(`${title} · Whipl`);
  });
}
