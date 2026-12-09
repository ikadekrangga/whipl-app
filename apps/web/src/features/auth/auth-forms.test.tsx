import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetCsrfToken } from '../../lib/api-client';
import { api, problem, server, useMswServer } from '../../test/msw';
import { renderWithProviders } from '../../test/render';
import { ForgotPasswordForm } from './forgot-password-form';
import { LoginForm } from './login-form';
import { RegisterForm } from './register-form';
import { ResetPasswordForm } from './reset-password-form';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/login' }));

useMswServer();

const user = {
  id: '0190d1a4-8d6a-7cc3-9f7e-1a2b3c4d5e6f',
  email: 'kadek@example.com',
  displayName: 'Kadek',
  role: 'learner',
  createdAt: '2026-12-09T00:00:00.000Z',
};

beforeEach(() => {
  router.replace.mockReset();
  resetCsrfToken();
  server.use(
    http.get('*/runtime-config', () => HttpResponse.json({ sentryDsn: null, environment: 'test' })),
    http.get(api('/auth/csrf'), () => HttpResponse.json({ csrfToken: 't' })),
  );
});

async function fillLogin(email = 'Kadek@Example.com ', password = 'secret-password') {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Masuk' }));
}

describe('LoginForm', () => {
  it('uses the right autocomplete hints', () => {
    renderWithProviders(<LoginForm next={undefined} />);
    expect(screen.getByLabelText('Email').getAttribute('autocomplete')).toBe('username');
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('current-password');
    // Submitted before hydration, the browser must not put the password in the URL.
    expect(screen.getByLabelText('Password').closest('form')?.getAttribute('method')).toBe('post');
  });

  it('checks the fields with the shared schema before sending anything', async () => {
    const login = vi.fn(() => HttpResponse.json({ user }));
    server.use(http.post(api('/auth/login'), login));
    renderWithProviders(<LoginForm next={undefined} />);

    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    expect(await screen.findByText('Format email tidak valid')).toBeTruthy();
    expect(screen.getByText('Password wajib diisi')).toBeTruthy();
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true');
    expect(login).not.toHaveBeenCalled();
  });

  it('locks the submit button while the request runs, then goes to a safe next path', async () => {
    let release: () => void = () => undefined;
    let body: unknown;
    server.use(
      http.post(api('/auth/login'), async ({ request }) => {
        body = await request.json();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json({ user });
      }),
    );
    renderWithProviders(<LoginForm next="/series/konvolusi" />);

    await fillLogin();

    const button = await screen.findByRole('button', { name: 'Memproses…' });
    expect(button).toHaveProperty('disabled', true);
    await waitFor(() => {
      expect(body).toEqual({ email: 'kadek@example.com', password: 'secret-password' });
    });
    release();
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/series/konvolusi');
    });
  });

  it('ignores an external next', async () => {
    server.use(http.post(api('/auth/login'), () => HttpResponse.json({ user })));
    renderWithProviders(<LoginForm next="https://evil.com" />);

    await fillLogin();

    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/');
    });
  });

  it('shows one generic message for wrong credentials', async () => {
    server.use(http.post(api('/auth/login'), () => problem(401, 'invalid_credentials')));
    renderWithProviders(<LoginForm next={undefined} />);

    await fillLogin();

    expect((await screen.findByRole('alert')).textContent).toBe('Email atau password salah.');
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe('RegisterForm', () => {
  it('answers 409 neutrally and puts 422 field errors under their fields', async () => {
    let attempt = 0;
    server.use(
      http.post(api('/auth/register'), () => {
        attempt += 1;
        return attempt === 1
          ? problem(409, 'conflict')
          : problem(422, 'validation_failed', {
              errors: [{ path: 'password', message: 'Password terlalu umum' }],
            });
      }),
    );
    renderWithProviders(<RegisterForm next={undefined} />);

    await userEvent.type(screen.getByLabelText('Nama tampilan'), 'Kadek');
    await userEvent.type(screen.getByLabelText('Email'), 'kadek@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'passwordpassword');
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Buat akun' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Tidak dapat mendaftar dengan email ini.',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Buat akun' }));

    expect(await screen.findByText('Password terlalu umum')).toBeTruthy();
    expect(screen.getByLabelText('Password').getAttribute('aria-describedby')).toContain(
      'register-password-error',
    );
  });
});

describe('ForgotPasswordForm', () => {
  it('shows the same confirmation whatever the email', async () => {
    server.use(
      http.post(api('/auth/password/forgot'), () =>
        HttpResponse.json({ message: 'x' }, { status: 202 }),
      ),
    );
    renderWithProviders(<ForgotPasswordForm />);

    await userEvent.type(screen.getByLabelText('Email'), 'siapa@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Kirim tautan reset' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Jika email tersebut terdaftar',
    );
  });
});

describe('ResetPasswordForm', () => {
  it('asks for a new link when the URL has no token', () => {
    renderWithProviders(<ResetPasswordForm token={undefined} />);
    expect(screen.getByRole('alert').textContent).toContain('Tautan reset tidak lengkap.');
    expect(screen.getByRole('link', { name: 'Minta tautan baru' }).getAttribute('href')).toBe(
      '/forgot-password',
    );
  });

  it('sends the token with the new password and removes it from the address bar', async () => {
    window.history.replaceState(null, '', '/reset-password?token=abc');
    let body: unknown;
    server.use(
      http.post(api('/auth/password/reset'), async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(<ResetPasswordForm token="abc" />);
    expect(window.location.search).toBe('');

    await userEvent.type(screen.getByLabelText('Password baru'), 'a-new-long-password');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan password' }));

    expect((await screen.findByRole('status')).textContent).toContain(
      'Password berhasil diperbarui.',
    );
    expect(body).toEqual({ token: 'abc', newPassword: 'a-new-long-password' });
  });

  it('explains an expired or used token', async () => {
    server.use(http.post(api('/auth/password/reset'), () => problem(422, 'token_invalid')));
    renderWithProviders(<ResetPasswordForm token="old" />);

    await userEvent.type(screen.getByLabelText('Password baru'), 'a-new-long-password');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan password' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Tautan reset tidak valid atau sudah kedaluwarsa.',
    );
  });
});
