import { expect, type Page, test } from '@playwright/test';

import { blockingViolations } from './support/axe';

// T8.1: the player on the /dev/player fixtures (US-04 AC1, AC2, AC4; NFR-03).

const LAST = 50; // morph.erosion, default 7×7 input and 3×3 square SE: 51 frames.

const step = (page: Page) => page.getByTestId('player-step');

async function openErosion(page: Page) {
  await page.goto('/dev/player');
  // The controls answer only once React has hydrated the server HTML.
  await expect(page.locator('section[data-ready]')).toBeVisible();
  await expect(step(page)).toHaveText(`Langkah 0 dari ${LAST}`);
}

test('US-04 AC1: three steps show step 3, one code line and the 3×3 window on the padded grid', async ({
  page,
}) => {
  await openErosion(page);
  const forward = page.getByRole('button', { name: 'Maju satu langkah' });
  for (let i = 0; i < 3; i++) await forward.click();

  await expect(step(page)).toHaveText(`Langkah 3 dari ${LAST}`);
  await expect(page.locator('li[aria-current="step"]')).toHaveCount(1);
  await expect(page.locator('li[aria-current="step"]')).toBeVisible();
  const pad = page.getByRole('grid', { name: 'Grid A (padding 0)' });
  await expect(pad.locator('[role="gridcell"][data-states~="window"]')).toHaveCount(9);
  await expect(pad.getByRole('gridcell', { name: /dalam jendela/ })).toHaveCount(9);
});

test('US-04 AC2: Play advances by itself and stops at the last step', async ({ page }) => {
  await openErosion(page);
  await page.getByRole('slider', { name: 'Kecepatan' }).fill('4');
  await expect(page.getByRole('slider', { name: 'Kecepatan' })).toHaveAttribute(
    'aria-valuetext',
    '4×',
  );
  await page.getByRole('button', { name: 'Putar' }).click();
  await expect(page.getByRole('button', { name: 'Jeda' })).toBeVisible();
  await expect(step(page)).not.toHaveText(`Langkah 0 dari ${LAST}`);
  await expect(step(page)).toHaveText(`Langkah ${LAST} dari ${LAST}`, { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Putar' })).toBeVisible();
});

test('US-04 AC4: → steps forward when the player has focus', async ({ page }) => {
  await openErosion(page);
  await page.getByRole('region', { name: /^Pemutar visualisasi/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(step(page)).toHaveText(`Langkah 1 dari ${LAST}`);
  await page.keyboard.press('ArrowLeft');
  await expect(step(page)).toHaveText(`Langkah 0 dari ${LAST}`);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: /dev/player (${scheme}) has no serious or critical violations`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openErosion(page);
    await page.getByRole('button', { name: 'Maju satu langkah' }).click();
    expect(await blockingViolations(page)).toEqual([]);
  });
}

test('fits a 360 px screen with the controls in reach', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openErosion(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await expect(page.getByRole('tab', { name: 'Grid' })).toBeVisible();
  await page.getByRole('tab', { name: 'Kode' }).click();
  await expect(page.locator('li[aria-current="step"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Putar' })).toBeInViewport();
});

test('the grid and the controls share a 1280×900 screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openErosion(page);
  await page.getByRole('button', { name: 'Maju satu langkah' }).click();
  await expect(page.getByRole('button', { name: 'Putar' })).toBeInViewport();
  await expect(page.getByRole('grid', { name: 'Grid A (padding 0)' })).toBeInViewport({ ratio: 1 });
});
