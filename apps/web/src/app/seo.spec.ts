// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pageMetadata } from '../lib/page-metadata';
import robots from './robots';
import sitemap from './sitemap';

const getCatalog = vi.hoisted(() => vi.fn());
vi.mock('../features/catalog/data', () => ({ getCatalog }));
vi.mock('../lib/env', () => ({ getEnv: () => ({ APP_ORIGIN: 'https://whipl.test' }) }));
vi.mock('next-intl/server', () => ({
  getTranslations: () => Promise.resolve((key: string) => `site ${key}`),
}));

afterEach(() => getCatalog.mockReset());

describe('sitemap.xml', () => {
  it('lists the public pages and every published series on the configured origin', async () => {
    getCatalog.mockResolvedValue([{ series: [{ slug: 'a' }] }, { series: [{ slug: 'b' }] }]);
    expect((await sitemap()).map(({ url }) => url)).toEqual([
      'https://whipl.test/',
      'https://whipl.test/series',
      'https://whipl.test/about',
      'https://whipl.test/series/a',
      'https://whipl.test/series/b',
    ]);
  });

  it('keeps the fixed pages when there is no catalog', async () => {
    getCatalog.mockResolvedValue(null);
    expect(await sitemap()).toHaveLength(3);
  });
});

it('robots.txt keeps crawlers out of the API and the signed-in areas', () => {
  const { rules, sitemap: url } = robots();
  expect(url).toBe('https://whipl.test/sitemap.xml');
  expect(rules).toMatchObject({
    disallow: expect.arrayContaining(['/api/', '/dev/', '/me', '/studio']),
  });
});

describe('pageMetadata', () => {
  it('uses the page title and description, also for Open Graph', async () => {
    expect(await pageMetadata('Series', 'Tentang.')).toMatchObject({
      title: 'Series',
      description: 'Tentang.',
      openGraph: { title: 'Series', description: 'Tentang.' },
    });
  });

  it('falls back to the site texts and leaves the title to the layout', async () => {
    const metadata = await pageMetadata(null, null);
    expect(metadata).not.toHaveProperty('title');
    expect(metadata).toMatchObject({
      description: 'site description',
      openGraph: { title: 'site title', description: 'site description' },
    });
  });
});
