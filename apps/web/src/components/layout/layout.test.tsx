import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api, problem, server, useMswServer } from '../../test/msw';
import { renderWithIntl, renderWithProviders } from '../../test/render';
import { ErrorView } from './error-view';
import { SiteFooter } from './site-footer';
import { MAIN_CONTENT_ID, SiteHeader } from './site-header';
import { StaticPage } from './static-page';

const pathname = vi.hoisted(() => ({ current: '/' }));
vi.mock('next/navigation', () => ({
  usePathname: () => pathname.current,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

useMswServer();

describe('SiteHeader', () => {
  beforeEach(() => {
    pathname.current = '/';
    // The header's account menu asks who is signed in: a visitor here.
    server.use(
      http.get('*/runtime-config', () =>
        HttpResponse.json({ sentryDsn: null, environment: 'test' }),
      ),
      http.get(api('/auth/me'), () => problem(401, 'unauthenticated')),
    );
  });

  it('the skip link is the first Tab stop and points at the main content', async () => {
    renderWithProviders(<SiteHeader />);
    await userEvent.tab();
    const skip = screen.getByRole('link', { name: 'Lewati ke konten utama' });
    expect(document.activeElement).toBe(skip);
    expect(skip.getAttribute('href')).toBe(`#${MAIN_CONTENT_ID}`);
  });

  it('marks the current page in the main navigation', () => {
    pathname.current = '/about';
    renderWithProviders(<SiteHeader />);
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    expect(within(nav).getByRole('link', { name: 'Tentang' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Beranda' }).getAttribute('aria-current')).toBe(
      null,
    );
    expect(screen.getByRole('link', { name: 'Whipl, ke beranda' }).getAttribute('href')).toBe('/');
  });

  it('the small-screen menu opens from the keyboard and lists every page', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SiteHeader />);
    screen.getByRole('button', { name: 'Buka menu' }).focus();
    await user.keyboard('{Enter}');
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Beranda', 'Series', 'Tentang']);
    expect(items[0]?.getAttribute('aria-current')).toBe('page');
  });
});

describe('SiteFooter', () => {
  it('links to about, privacy and terms', () => {
    renderWithIntl(<SiteFooter />);
    const nav = screen.getByRole('navigation', { name: 'Tautan situs' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/about', '/privacy', '/terms']);
    expect(screen.getByText(`© ${new Date().getFullYear()} Whipl`)).toBeDefined();
  });
});

describe('StaticPage and ErrorView', () => {
  it.each([
    ['about', 'Tentang Whipl'],
    ['privacy', 'Kebijakan Privasi'],
    ['terms', 'Ketentuan Layanan'],
  ] as const)('%s has its heading', (page, title) => {
    renderWithIntl(<StaticPage page={page} />);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeDefined();
  });

  it('ErrorView shows the code, title and actions', () => {
    renderWithIntl(
      <ErrorView code="404" title="Hilang" body="Tidak ada." actions={<a href="/">Pulang</a>} />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Hilang' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Pulang' })).toBeDefined();
  });
});
