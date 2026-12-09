import { expect, type Page, test } from '@playwright/test';

import { resetPathFrom, waitForEmailText } from './support/mailpit';

// T7.3: the account flow through the real stack (Nginx → web + API, PostgreSQL, Redis,
// Mailpit). One fresh account per browser and run.

const oldPassword = 'kata-sandi-lama-123';
const newPassword = 'kata-sandi-baru-456';

async function login(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
}

async function logout(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: `Menu akun ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Keluar' }).click();
  await expect(page.getByRole('link', { name: 'Masuk' })).toBeVisible();
  // Logout ends on the home page; let that navigation finish before the next one.
  await expect(page).toHaveURL('/');
}

test('register → logout → login → forgot password → reset → login with the new password', async ({
  page,
  request,
}, testInfo) => {
  // Six steps through the whole stack, including waiting for an email.
  test.setTimeout(90_000);
  const name = `E2E ${testInfo.project.name}`;
  const email = `e2e-${testInfo.project.name}-${Date.now()}@example.com`;

  await test.step('register', async () => {
    await page.goto('/register');
    await expect(page.getByRole('heading', { name: 'Buat akun Whipl' })).toBeVisible();
    await page.getByLabel('Nama tampilan').fill(name);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(oldPassword);
    await page.getByRole('button', { name: 'Buat akun' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: `Menu akun ${name}` })).toBeVisible();
  });

  await test.step('logout', async () => {
    await logout(page, name);
  });

  await test.step('login', async () => {
    await page.getByRole('link', { name: 'Masuk' }).click();
    await expect(page.getByRole('heading', { name: 'Masuk ke Whipl' })).toBeVisible();
    await login(page, email, oldPassword);
    await expect(page.getByRole('button', { name: `Menu akun ${name}` })).toBeVisible();
    await logout(page, name);
  });

  const resetPath = await test.step('forgot password', async () => {
    await page.getByRole('link', { name: 'Masuk' }).click();
    await expect(page.getByRole('heading', { name: 'Masuk ke Whipl' })).toBeVisible();
    await page.getByRole('link', { name: 'Lupa password?' }).click();
    await expect(page.getByRole('heading', { name: 'Lupa password' })).toBeVisible();
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Kirim tautan reset' }).click();
    await expect(page.getByRole('status')).toContainText('Jika email tersebut terdaftar');
    return resetPathFrom(await waitForEmailText(request, email));
  });

  await test.step('reset', async () => {
    await page.goto(resetPath);
    // The one-time token leaves the address bar as soon as the page has it.
    await expect(page).toHaveURL('/reset-password');
    await page.getByLabel('Password baru').fill(newPassword);
    await page.getByRole('button', { name: 'Simpan password' }).click();
    await expect(page.getByRole('status')).toContainText('Password berhasil diperbarui.');
  });

  await test.step('the old password no longer works, the new one does', async () => {
    await page.getByRole('link', { name: 'Masuk dengan password baru' }).click();
    await expect(page.getByRole('heading', { name: 'Masuk ke Whipl' })).toBeVisible();
    await login(page, email, oldPassword);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      'Email atau password salah.',
    );

    // An external ?next= is ignored: the login lands on this site.
    await page.goto('/login?next=https://evil.com');
    await login(page, email, newPassword);
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('button', { name: `Menu akun ${name}` })).toBeVisible();
  });
});

test('a private page without a session goes to the login page and back', async ({ page }) => {
  await page.goto('/me/snippets?page=2');
  await expect(page).toHaveURL('/login?next=%2Fme%2Fsnippets%3Fpage%3D2');
  await expect(page.getByRole('heading', { name: 'Masuk ke Whipl' })).toBeVisible();
});
