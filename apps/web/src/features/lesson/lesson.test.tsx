import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { ProgressOverview, PublicVisualization } from '@whipl/shared';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { api, problem, server, useMswServer } from '../../test/msw';
import { renderWithProviders } from '../../test/render';
import { LessonActions } from './lesson-actions';
import { LessonVisualization, UnknownVisualizerError } from './lesson-visualization';
import { withLessonStatus } from './use-lesson-progress';

vi.mock('next/navigation', () => ({ usePathname: () => '/series/morfologi/erosi' }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock('../../lib/sentry', () => ({ reportError, startErrorReporting: () => Promise.resolve() }));

useMswServer();

const id = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const lessonId = id(1);
const puts = vi.fn();
let failPut = false;
/** The server's progress, as PUT left it. */
let stored: ProgressOverview['lessons'] = [];

function signedIn(lessons: ProgressOverview['lessons'] = []) {
  stored = lessons;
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
    http.get(api('/me/progress'), () => HttpResponse.json({ lessons: stored, series: [] })),
  );
}

beforeEach(() => {
  puts.mockClear();
  reportError.mockClear();
  failPut = false;
  stored = [];
  server.use(
    http.get(api('/auth/me'), () => problem(401, 'unauthenticated')),
    http.get(api('/auth/csrf'), () => HttpResponse.json({ csrfToken: 'token' })),
    http.put(api(`/me/progress/${lessonId}`), async ({ request }) => {
      const body = (await request.json()) as { status: string };
      puts(body.status);
      if (failPut) return problem(503, 'unavailable');
      const saved = { lessonId, status: body.status as 'completed', completedAt: null };
      stored = [saved];
      return HttpResponse.json(saved);
    }),
  );
});

describe('LessonActions', () => {
  it('offers a visitor the login page, back to this lesson', async () => {
    renderWithProviders(<LessonActions lessonId={lessonId} />);
    const login = await screen.findByRole('link', { name: 'Masuk untuk menandai selesai' });
    expect(login.getAttribute('href')).toBe('/login?next=%2Fseries%2Fmorfologi%2Ferosi');
    expect(screen.getByRole('link', { name: 'Coba tulis sendiri' }).getAttribute('href')).toBe(
      `/playground?lesson=${lessonId}`,
    );
  });

  it('marks the lesson complete (US-11 AC1)', async () => {
    signedIn();
    renderWithProviders(<LessonActions lessonId={lessonId} />);
    const button = await screen.findByRole('button', { name: 'Tandai selesai' });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    expect(await screen.findByText('Lesson ini sudah selesai')).toBeTruthy();
    expect(puts).toHaveBeenCalledWith('completed');
  });

  it('rolls back when saving fails, and retries from the toast', async () => {
    signedIn();
    failPut = true;
    renderWithProviders(<LessonActions lessonId={lessonId} />);
    const button = await screen.findByRole('button', { name: 'Tandai selesai' });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button);
    expect(await screen.findByText('Progress gagal disimpan.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tandai selesai' })).toBeTruthy();
    expect(screen.queryByText('Lesson ini sudah selesai')).toBeNull();

    failPut = false;
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('Lesson ini sudah selesai')).toBeTruthy();
    expect(puts.mock.calls).toEqual([['completed'], ['completed']]);
  });
});

describe('LessonVisualization', () => {
  const visualization = (visualizerType: string): PublicVisualization => ({
    id: id(2),
    visualizerType,
    visualizerVersion: 1,
    title: 'Erosi kecil',
    config: {
      image: [
        [1, 1, 1],
        [1, 1, 1],
        [1, 1, 1],
      ],
      se: { shape: 'square', size: 3 },
    },
  });

  it('says a type the frontend does not know is not available yet, and reports it', async () => {
    renderWithProviders(
      <LessonVisualization lessonId={lessonId} visualization={visualization('morph.unknown')} />,
    );
    expect(await screen.findByText('Visualizer belum tersedia')).toBeTruthy();
    expect(screen.getByText(/“morph\.unknown”/)).toBeTruthy();
    expect(reportError).toHaveBeenCalledWith(expect.any(UnknownVisualizerError));

    renderWithProviders(
      <LessonVisualization lessonId={lessonId} visualization={visualization('nope')} />,
    );
    await waitFor(() => expect(screen.getAllByText('Visualizer belum tersedia')).toHaveLength(2));
  });

  it('shows the player, and reaching the last step marks the lesson in progress once', async () => {
    signedIn();
    renderWithProviders(
      <LessonVisualization lessonId={lessonId} visualization={visualization('morph.erosion')} />,
    );
    const player = await screen.findByRole('region', { name: /Erosi kecil/ });
    await waitFor(() => expect(player.hasAttribute('data-ready')).toBe(true));
    // Wait for the progress overview, which `start` needs to know the lesson is not started.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    const toEnd = screen.getByRole('button', { name: 'Ke langkah terakhir' });
    fireEvent.click(toEnd);
    await waitFor(() => expect(puts).toHaveBeenCalledWith('in_progress'));
    fireEvent.click(screen.getByRole('button', { name: 'Ke langkah pertama' }));
    fireEvent.click(toEnd);
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(puts).toHaveBeenCalledTimes(1);
  });
});

describe('withLessonStatus', () => {
  const overview: ProgressOverview = {
    lessons: [{ lessonId: id(3), status: 'completed', completedAt: '2026-12-01T00:00:00.000Z' }],
    series: [],
  };

  it('adds or updates a lesson, most recent first', () => {
    const next = withLessonStatus(overview, lessonId, 'in_progress');
    expect(next.lessons.map((item) => [item.lessonId, item.status])).toEqual([
      [lessonId, 'in_progress'],
      [id(3), 'completed'],
    ]);
    expect(withLessonStatus(next, lessonId, 'completed').lessons[0]?.completedAt).not.toBeNull();
  });

  it('keeps a completed lesson completed', () => {
    expect(withLessonStatus(overview, id(3), 'in_progress')).toBe(overview);
  });
});
