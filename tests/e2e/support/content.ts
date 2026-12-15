import { type APIRequestContext, expect } from '@playwright/test';

import { apiWrite } from './api';

// Test content made through the CMS API as the seeded author (apps/api/prisma/seed-data).
// Every helper finds what an earlier run or another browser already made, so the projects can
// run side by side and again.

export const E2E_CATEGORY = { slug: 'uji-e2e', name: 'Uji E2E' } as const;
/**
 * A series per test and browser (`key`, e.g. "webkit-xss"): lessons created at the same moment
 * in one series collide on their position, which the API answers with a 500 (TASKS.md, Temuan
 * T8.4).
 */
export function e2eSeries(key: string): { slug: string; title: string } {
  return { slug: `e2e-${key}`, title: `Series uji E2E (${key})` };
}

interface Versioned {
  id: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  version: number;
}

async function json<T>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`/api/v1${path}`);
  expect(response.ok(), `GET ${path}: ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

/** Runs `create`; on a conflict (made by someone else meanwhile) looks it up again. */
async function findOrCreate<T>(
  find: () => Promise<T | undefined>,
  create: () => Promise<{ status: () => number }>,
): Promise<T> {
  const existing = await find();
  if (existing !== undefined) return existing;
  const response = await create();
  expect([201, 409]).toContain(response.status());
  const made = await find();
  expect(made).toBeDefined();
  return made as T;
}

export async function ensureCategory(author: APIRequestContext): Promise<string> {
  const find = async () =>
    (await json<{ items: { id: string; slug: string }[] }>(author, '/admin/categories')).items.find(
      ({ slug }) => slug === E2E_CATEGORY.slug,
    )?.id;
  return findOrCreate(find, () =>
    apiWrite(author, 'POST', '/admin/categories', { ...E2E_CATEGORY, orderIndex: 9000 }),
  );
}

export async function ensureSeries(author: APIRequestContext, project: string): Promise<Versioned> {
  const series = e2eSeries(project);
  const categoryId = await ensureCategory(author);
  const find = async () =>
    (
      await json<{ items: Versioned[] }>(author, `/admin/series?categoryId=${categoryId}&limit=100`)
    ).items.find(({ slug }) => slug === series.slug);
  return findOrCreate(find, () =>
    apiWrite(author, 'POST', '/admin/series', { ...series, categoryId }),
  );
}

export interface LessonInput {
  slug: string;
  title: string;
  contentMd: string;
  /** With a morph.erosion visualizer (its default config). */
  visualizer?: boolean;
}

export async function ensureLesson(
  author: APIRequestContext,
  seriesId: string,
  input: LessonInput,
): Promise<Versioned> {
  const find = async () =>
    (await json<{ lessons: Versioned[] }>(author, `/admin/series/${seriesId}`)).lessons.find(
      ({ slug }) => slug === input.slug,
    );
  const existing = await find();
  if (existing !== undefined) return existing;
  const { visualizer = false, ...fields } = input;
  const lesson = await findOrCreate(find, () =>
    apiWrite(author, 'POST', '/admin/lessons', {
      ...fields,
      seriesId,
      summary: null,
      estimatedMinutes: 5,
    }),
  );
  if (visualizer) {
    const { items } = await json<{ items: { type: string; defaultConfig: unknown }[] }>(
      author,
      '/admin/visualizer-types',
    );
    const erosion = items.find(({ type }) => type === 'morph.erosion');
    const added = await apiWrite(author, 'POST', `/admin/lessons/${lesson.id}/visualizations`, {
      visualizerType: 'morph.erosion',
      title: 'Erosi uji',
      config: erosion?.defaultConfig,
      orderIndex: 0,
    });
    expect(added.status()).toBe(201);
  }
  return find() as Promise<Versioned>;
}

/** Publishes (or archives) a lesson or series unless it already is; tolerates a race. */
export async function setStatus(
  author: APIRequestContext,
  kind: 'lessons' | 'series',
  id: string,
  action: 'publish' | 'archive',
): Promise<void> {
  const target = action === 'publish' ? 'published' : 'archived';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await json<Versioned>(author, `/admin/${kind}/${id}`);
    if (current.status === target) return;
    const response = await apiWrite(author, 'POST', `/admin/${kind}/${id}/${action}`, {
      version: current.version,
    });
    if (response.ok()) return;
    expect(response.status(), `${action} ${kind}`).toBe(409);
  }
  throw new Error(`could not ${action} ${kind} ${id}`);
}
