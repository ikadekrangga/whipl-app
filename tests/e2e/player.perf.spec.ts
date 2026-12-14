import { expect, test } from '@playwright/test';

// T8.1, NFR-03. Runs in the chromium-perf project (playwright.config.ts): after every other
// test, alone, since long tasks measure the machine as much as the page. Chromium only: the
// Long Tasks API (PerformanceObserver "longtask") exists nowhere else.

test('NFR-03: plays 2,000 frames on a 10×10 grid without a long task over 50 ms', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('/dev/player?fixture=perf');
  await expect(page.locator('section[data-ready]')).toBeVisible();
  await expect(page.getByTestId('player-step')).toHaveText('Langkah 0 dari 1999');
  await page.getByRole('slider', { name: 'Kecepatan' }).fill('4');
  await expect(page.getByRole('slider', { name: 'Kecepatan' })).toHaveAttribute(
    'aria-valuetext',
    '4×',
  );

  await page.evaluate(() => {
    const store: number[] = [];
    (window as unknown as { longTasks: number[] }).longTasks = store;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.push(Math.round(entry.duration));
    }).observe({ type: 'longtask' });
  });
  await page.getByRole('button', { name: 'Putar' }).click();
  await expect(page.getByTestId('player-step')).toHaveText('Langkah 1999 dari 1999', {
    timeout: 100_000,
  });

  const longTasks = await page.evaluate(
    () => (window as unknown as { longTasks: number[] }).longTasks,
  );
  expect(longTasks.filter((ms) => ms > 50)).toEqual([]);
});
