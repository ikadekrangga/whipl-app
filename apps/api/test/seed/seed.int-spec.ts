import { verify } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { KERNEL_PRESETS, registry } from '@whipl/visualizer-engine';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inject } from 'vitest';

import { seed, visualizationFields } from '../../prisma/seed.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import { truncateAll } from '../setup/reset.js';

const PASSWORD = 'seed-test-password';

describe('prisma/seed.ts', () => {
  let db: PrismaClient;

  beforeAll(() => {
    // As whipl_app, like `pnpm db:seed` with DATABASE_URL.
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: inject('databaseUrl') }) });
  });

  beforeEach(truncateAll);

  afterAll(async () => {
    await db.$disconnect();
  });

  async function counts() {
    const [categories, series, lessons, publishedLessons, visualizations, users] =
      await Promise.all([
        db.category.count(),
        db.series.count({ where: { status: 'published' } }),
        db.lesson.count(),
        db.lesson.count({ where: { status: 'published' } }),
        db.visualization.count(),
        db.user.count(),
      ]);
    return { categories, series, lessons, publishedLessons, visualizations, users };
  }

  it('creates 2 categories, 4 series, 16 published lessons and 3 dev users', async () => {
    await expect(seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD })).resolves.toEqual({
      categories: 2,
      series: 4,
      lessons: 16,
      visualizations: 27,
      users: 3,
    });
    expect(await counts()).toEqual({
      categories: 2,
      series: 4,
      lessons: 16,
      publishedLessons: 16,
      visualizations: 27,
      users: 3,
    });

    const admin = await db.user.findUniqueOrThrow({ where: { email: 'admin@whipl.local' } });
    expect(admin.role).toBe('admin');
    expect(admin.passwordHash).toMatch(/^\$argon2id\$/);
    await expect(verify(admin.passwordHash ?? '', PASSWORD)).resolves.toBe(true);

    // Lessons keep the PRD order and are searchable (search_vector is generated).
    const s3 = await db.series.findUniqueOrThrow({
      where: { slug: 'morphological-image-processing' },
      include: { lessons: { orderBy: { orderIndex: 'asc' }, select: { slug: true } } },
    });
    expect(s3.lessons.map((lesson) => lesson.slug)).toEqual([
      'citra-biner-dan-structuring-element',
      'erosi',
      'dilasi',
      'opening-dan-closing',
      'boundary-extraction-dan-hole-filling',
    ]);
    const hits = await db.$queryRaw<{ slug: string }[]>`
      SELECT slug FROM lessons
      WHERE status = 'published' AND search_vector @@ plainto_tsquery('simple', 'erosi')
      ORDER BY ts_rank(search_vector, plainto_tsquery('simple', 'erosi')) DESC LIMIT 3`;
    expect(hits.map((hit) => hit.slug)).toContain('erosi');
  });

  it('attaches the visualizations of all 16 lessons with configs valid for the engine', async () => {
    await seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD });
    const rows = await db.visualization.findMany({
      orderBy: [
        { lesson: { series: { slug: 'asc' } } },
        { lesson: { orderIndex: 'asc' } },
        { orderIndex: 'asc' },
      ],
      include: { lesson: { select: { slug: true } } },
    });
    expect(rows.map((v) => [v.lesson.slug, v.orderIndex, v.visualizerType])).toEqual([
      ['array-2d-dan-indexing', 0, 'array.indexing'],
      ['slicing-dan-padding', 0, 'array.slicing'],
      ['slicing-dan-padding', 1, 'array.padding'],
      ['loop-bersarang', 0, 'loop.traversal'],
      ['operasi-per-piksel', 0, 'loop.pointwise'],
      ['sliding-window', 0, 'conv.sliding_window'],
      ['sliding-window', 1, 'conv.sliding_window'],
      ['korelasi-vs-konvolusi', 0, 'conv.correlation'],
      ['korelasi-vs-konvolusi', 1, 'conv.convolution'],
      ['filter-linear', 0, 'conv.convolution'],
      ['filter-linear', 1, 'conv.convolution'],
      ['filter-linear', 2, 'conv.convolution'],
      ['filter-linear', 3, 'conv.convolution'],
      ['filter-linear', 4, 'conv.convolution'],
      ['filter-non-linear', 0, 'filter.rank'],
      ['citra-biner-dan-structuring-element', 0, 'morph.structuring_element'],
      ['erosi', 0, 'morph.erosion'],
      ['erosi', 1, 'morph.erosion'],
      ['dilasi', 0, 'morph.dilation'],
      ['opening-dan-closing', 0, 'morph.opening'],
      ['opening-dan-closing', 1, 'morph.closing'],
      ['boundary-extraction-dan-hole-filling', 0, 'morph.boundary'],
      ['boundary-extraction-dan-hole-filling', 1, 'morph.hole_filling'],
      ['thresholding-dan-otsu', 0, 'seg.otsu'],
      ['connected-components-bfs', 0, 'seg.connected_components'],
      ['connected-components-bfs', 1, 'seg.connected_components'],
      ['region-growing', 0, 'seg.region_growing'],
    ]);
    expect(new Set(rows.map((v) => v.lesson.slug)).size).toBe(16);
    for (const row of rows) {
      const plugin = registry.get(row.visualizerType);
      expect(row.visualizerVersion).toBe(plugin.version);
      expect(plugin.configSchema.safeParse(row.config).success).toBe(true);
    }
    const bySlug = (slug: string) => rows.filter((v) => v.lesson.slug === slug);
    expect(bySlug('operasi-per-piksel')[0]?.config).toMatchObject({
      op: 'threshold',
      threshold: 128,
    });
    // Presets override only the kernel; the rest comes from the plugin's defaultConfig.
    expect(bySlug('filter-linear').map((v) => v.config)).toEqual(
      (['mean', 'gaussian', 'sobel_x', 'sobel_y', 'laplacian'] as const).map((preset) => ({
        ...(registry.get('conv.convolution').defaultConfig as object),
        kernel: KERNEL_PRESETS[preset],
      })),
    );
    expect(bySlug('sliding-window')[1]?.config).toMatchObject({ padding: 'none' });
    expect(bySlug('erosi')[1]?.config).toMatchObject({ se: { shape: 'cross', size: 3 } });
    expect(bySlug('connected-components-bfs')[1]?.config).toMatchObject({ connectivity: 8 });
  });

  it('refuses a visualization the engine does not accept', () => {
    expect(() => visualizationFields({ type: 'array.nope', title: 'x' })).toThrow(/unknown/);
    expect(() =>
      visualizationFields({ type: 'array.padding', title: 'x', config: { size: 9 } }),
    ).toThrow();
  });

  it('is idempotent: seeding twice leaves the same rows and ids', async () => {
    await seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD });
    const before = await counts();
    const idsBefore = await db.lesson.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
    const visualizationIdsBefore = await db.visualization.findMany({
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const adminBefore = await db.user.findUniqueOrThrow({ where: { email: 'admin@whipl.local' } });

    await seed(db, { NODE_ENV: 'test', SEED_DEFAULT_PASSWORD: PASSWORD });

    expect(await counts()).toEqual(before);
    expect(await db.lesson.findMany({ select: { id: true }, orderBy: { id: 'asc' } })).toEqual(
      idsBefore,
    );
    expect(
      await db.visualization.findMany({ select: { id: true }, orderBy: { id: 'asc' } }),
    ).toEqual(visualizationIdsBefore);
    const adminAfter = await db.user.findUniqueOrThrow({ where: { email: 'admin@whipl.local' } });
    expect(adminAfter.passwordHash).toBe(adminBefore.passwordHash);
  });

  it('creates no dev users with NODE_ENV=production (and needs no password)', async () => {
    await expect(seed(db, { NODE_ENV: 'production' })).resolves.toMatchObject({ users: 0 });
    expect(await counts()).toEqual({
      categories: 2,
      series: 4,
      lessons: 16,
      publishedLessons: 16,
      visualizations: 27,
      users: 0,
    });
  });

  it('refuses to create dev users without SEED_DEFAULT_PASSWORD', async () => {
    await expect(seed(db, { NODE_ENV: 'development' })).rejects.toThrow(/SEED_DEFAULT_PASSWORD/);
    expect(await db.category.count()).toBe(0);
  });
});
