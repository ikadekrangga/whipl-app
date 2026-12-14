import { expect, type Page, test } from '@playwright/test';

import { blockingViolations } from './support/axe';

// T8.2: editing the input and parameters of a built-in visualizer (US-05 AC1, AC2).

const step = (page: Page) => page.getByTestId('player-step');
const play = (page: Page) => page.getByRole('button', { name: 'Putar' });

async function openForm(page: Page, fixture: string) {
  await page.goto(`/dev/player?fixture=${fixture}`);
  // The controls answer only once React has hydrated the server HTML.
  await expect(page.locator('section[data-ready]')).toBeVisible();
  await page.getByText('Ubah input dan parameter').click();
}

test('US-05 AC1: a cell of 300 is marked, explained, and disables Play', async ({ page }) => {
  await openForm(page, 'pointwise');
  const cell = page.getByRole('textbox', { name: 'baris 0 kolom 1' });
  await cell.fill('300');

  await expect(cell).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Nilai 0–255', { exact: true })).toBeVisible();
  await expect(play(page)).toBeDisabled();
  expect(await blockingViolations(page)).toEqual([]);

  await cell.fill('30');
  await expect(cell).not.toHaveAttribute('aria-invalid');
  await expect(play(page)).toBeEnabled();
});

test('US-05 AC2: Acak makes a new valid matrix and returns to step 0', async ({ page }) => {
  await openForm(page, 'pointwise');
  const cells = page.getByRole('group', { name: 'Sel Citra' }).getByRole('textbox');
  const values = () =>
    cells.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  const before = await values();
  await page.getByRole('button', { name: 'Maju satu langkah' }).click();
  await expect(step(page)).toHaveText(/^Langkah 1 /);

  await page.getByRole('button', { name: 'Acak' }).click();
  await expect(step(page)).toHaveText(/^Langkah 0 /);
  await expect(play(page)).toBeEnabled();
  const after = await values();
  expect(after).toHaveLength(before.length);
  expect(after).not.toEqual(before);
  for (const value of after) {
    expect(Number(value)).toBeGreaterThanOrEqual(0);
    expect(Number(value)).toBeLessThanOrEqual(255);
  }
});

for (const scheme of ['light', 'dark'] as const) {
  for (const fixture of ['erosion', 'convolution']) {
    test(`axe: form of ${fixture} (${scheme}) has no serious or critical violations`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openForm(page, fixture);
      expect(await blockingViolations(page)).toEqual([]);
    });
  }
}

test('the form fits a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const fixture of ['erosion', 'convolution']) {
    await openForm(page, fixture);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
});

test('a long trace comes from the Web Worker', async ({ page }) => {
  const started = page.waitForEvent('worker');
  await page.goto('/dev/player?fixture=worker');
  await started;
  // 10 frames are made on the page; the other 41 only exist in the worker's trace.
  await expect(step(page)).toHaveText('Langkah 0 dari 50');
  await expect(play(page)).toBeEnabled();
});
