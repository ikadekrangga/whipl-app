import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetCsrfToken } from '../../lib/api-client';
import { api, problem, server, useMswServer } from '../../test/msw';
import { renderWithProviders } from '../../test/render';
import { AccountMenu } from './account-menu';

const nav = vi.hoisted(() => ({
  pathname: '/series/konvolusi',
  router: { push: vi.fn(), refresh: vi.fn(), replace: vi.fn() },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => nav.router,
  usePathname: () => nav.pathname,
}));

useMswServer();

beforeEach(() => {
  resetCsrfToken();
  nav.pathname = '/series/konvolusi';
  server.use(
    http.get('*/runtime-config', () => HttpResponse.json({ sentryDsn: null, environment: 'test' })),
    http.get(api('/auth/csrf'), () => HttpResponse.json({ csrfToken: 't' })),
  );
});

describe('AccountMenu', () => {
  it('offers login to a visitor, returning to the current page', async () => {
    server.use(http.get(api('/auth/me'), () => problem(401, 'unauthenticated')));
    renderWithProviders(<AccountMenu />);

    const link = await screen.findByRole('link', { name: 'Masuk' });
    expect(link.getAttribute('href')).toBe('/login?next=%2Fseries%2Fkonvolusi');
  });

  it('does not send the login page back to itself', async () => {
    nav.pathname = '/login';
    server.use(http.get(api('/auth/me'), () => problem(401, 'unauthenticated')));
    renderWithProviders(<AccountMenu />);

    expect((await screen.findByRole('link', { name: 'Masuk' })).getAttribute('href')).toBe(
      '/login',
    );
  });

  it('shows the signed-in user and logs out from the menu', async () => {
    let signedIn = true;
    server.use(
      http.get(api('/auth/me'), () =>
        signedIn
          ? HttpResponse.json({
              user: {
                id: '0190d1a4-8d6a-7cc3-9f7e-1a2b3c4d5e6f',
                email: 'kadek@example.com',
                displayName: 'Kadek',
                role: 'learner',
                createdAt: '2026-12-09T00:00:00.000Z',
              },
            })
          : problem(401, 'unauthenticated'),
      ),
      http.post(api('/auth/logout'), () => {
        signedIn = false;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithProviders(<AccountMenu />);

    await userEvent.click(await screen.findByRole('button', { name: 'Menu akun Kadek' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Keluar' }));

    expect(await screen.findByRole('link', { name: 'Masuk' })).toBeTruthy();
    await waitFor(() => {
      expect(nav.router.push).toHaveBeenCalledWith('/');
    });
  });
});
