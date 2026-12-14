import { act, render, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api, problem, server, useMswServer } from '../../test/msw';
import { renderWithProviders } from '../../test/render';
import { CatalogSkeleton, CatalogView } from './catalog-view';
import type { CatalogSection } from './data';
import { RefreshUntilReady } from './refresh-until-ready';
import { LessonMarker } from './series-progress';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const router = { refresh };

useMswServer();

const id = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const sections: CatalogSection[] = [
  {
    category: { id: id(1), slug: 'citra', name: 'Citra', description: 'Filter.', orderIndex: 0 },
    series: [
      {
        id: id(2),
        slug: 'morfologi',
        title: 'Morfologi',
        summary: 'Erosi dan dilasi.',
        difficulty: 'intermediate',
        lessonCount: 5,
        category: { slug: 'citra', name: 'Citra' },
      },
    ],
  },
];
const progressRequests = vi.fn();

function signedIn(progress: unknown) {
  server.use(
    http.get(api('/auth/me'), () =>
      HttpResponse.json({
        user: {
          id: id(9),
          email: 'a@example.com',
          displayName: 'Ayu',
          role: 'learner',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      }),
    ),
    http.get(api('/me/progress'), () => {
      progressRequests();
      return HttpResponse.json(progress as object);
    }),
  );
}

beforeEach(() => {
  progressRequests.mockClear();
  server.use(
    http.get('*/runtime-config', () => HttpResponse.json({ sentryDsn: null, environment: 'test' })),
    http.get(api('/auth/me'), () => problem(401, 'unauthenticated')),
  );
});

describe('CatalogView', () => {
  it('shows a card per series: title, summary, difficulty and lesson count', () => {
    renderWithProviders(<CatalogView sections={sections} />);
    const section = within(screen.getByRole('region', { name: 'Citra' }));
    const link = section.getByRole('link', { name: 'Morfologi' });
    expect(link.getAttribute('href')).toBe('/series/morfologi');
    for (const text of ['Erosi dan dilasi.', 'Menengah', '5 lesson']) {
      expect(section.getByText(text)).toBeTruthy();
    }
    expect(screen.queryByText(/%/)).toBeNull();
    expect(progressRequests).not.toHaveBeenCalled();
  });

  it('shows 40% after 2 of 5 lessons (US-01 AC2)', async () => {
    signedIn({ lessons: [], series: [{ seriesId: id(2), completed: 2, total: 5 }] });
    const { container } = renderWithProviders(<CatalogView sections={sections} />);
    expect(await screen.findByText('40%')).toBeTruthy();
    expect(container.querySelectorAll('.bg-accent')).toHaveLength(2);
  });

  it('says so when nothing is published, and announces loading', () => {
    renderWithProviders(<CatalogView sections={[]} />);
    expect(screen.getByText('Belum ada series yang diterbitkan.')).toBeTruthy();
    renderWithProviders(<CatalogSkeleton />);
    expect(screen.getByRole('status').textContent).toBe('Memuat katalog');
  });
});

it('LessonMarker checks completed lessons and names the state', async () => {
  signedIn({
    lessons: [
      { lessonId: id(3), status: 'completed', completedAt: '2026-12-01T00:00:00.000Z' },
      { lessonId: id(4), status: 'in_progress', completedAt: null },
    ],
    series: [],
  });
  renderWithProviders(
    <>
      <LessonMarker lessonId={id(3)} number={1} />
      <LessonMarker lessonId={id(4)} number={2} />
      <LessonMarker lessonId={id(5)} number={3} />
    </>,
  );
  expect(await screen.findByText('selesai')).toBeTruthy();
  expect(screen.getByText('sedang dipelajari')).toBeTruthy();
  expect(screen.queryByText('1')).toBeNull();
  expect(screen.getByText('3')).toBeTruthy();
});

it('RefreshUntilReady asks again a limited number of times and stops when it leaves', () => {
  vi.useFakeTimers();
  const { unmount } = render(<RefreshUntilReady />);
  act(() => vi.advanceTimersByTime(1500));
  expect(refresh).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(60_000));
  expect(refresh).toHaveBeenCalledTimes(10);
  unmount();
  vi.useRealTimers();
});
