import { describe, expect, it } from 'vitest';

import {
  categoryCreateSchema,
  categoryUpdateSchema,
  lessonCreateSchema,
  lessonUpdateSchema,
  reorderLessonsSchema,
  seriesCreateSchema,
  seriesUpdateSchema,
  VISUALIZATION_CONFIG_MAX_BYTES,
  visualizationCreateSchema,
  visualizationUpdateSchema,
} from './admin-content.js';

const ID = '0193a1b2-0000-7000-8000-000000000001';
const ID2 = '0193a1b2-0000-7000-8000-000000000002';

describe('admin content schemas', () => {
  it('create fills in the defaults', () => {
    expect(categoryCreateSchema.parse({ slug: 'a', name: 'A' })).toEqual({
      slug: 'a',
      name: 'A',
      orderIndex: 0,
    });
    expect(seriesCreateSchema.parse({ categoryId: ID, slug: 's', title: 'S' })).toMatchObject({
      difficulty: 'beginner',
      orderIndex: 0,
    });
    expect(lessonCreateSchema.parse({ seriesId: ID, slug: 'l', title: 'L' })).toMatchObject({
      contentMd: '',
      estimatedMinutes: 10,
    });
  });

  it('update keeps only the fields sent (no defaults that would reset others)', () => {
    expect(categoryUpdateSchema.parse({ name: 'B' })).toEqual({ name: 'B' });
    expect(seriesUpdateSchema.parse({ title: 'T', version: 2 })).toEqual({
      title: 'T',
      version: 2,
    });
    expect(lessonUpdateSchema.parse({ title: 'T', version: 2 })).toEqual({
      title: 'T',
      version: 2,
    });
  });

  it('update needs at least one field besides version', () => {
    expect(categoryUpdateSchema.safeParse({}).success).toBe(false);
    expect(seriesUpdateSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(lessonUpdateSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(lessonUpdateSchema.safeParse({ title: 'T' }).success).toBe(false);
  });

  it('rejects unknown fields such as status or seriesId on update', () => {
    expect(lessonUpdateSchema.safeParse({ status: 'published', version: 1 }).success).toBe(false);
    expect(lessonUpdateSchema.safeParse({ seriesId: ID, version: 1 }).success).toBe(false);
  });

  it('reorder rejects duplicate ids', () => {
    expect(reorderLessonsSchema.safeParse({ lessonIds: [ID, ID2] }).success).toBe(true);
    expect(reorderLessonsSchema.safeParse({ lessonIds: [ID, ID] }).success).toBe(false);
  });

  it('visualization config is required and at most 32 KB', () => {
    const base = { visualizerType: 'morph.erosion' };
    expect(visualizationCreateSchema.safeParse(base).success).toBe(false);
    expect(visualizationCreateSchema.safeParse({ ...base, config: { a: 1 } }).success).toBe(true);
    const big = { data: 'x'.repeat(VISUALIZATION_CONFIG_MAX_BYTES) };
    const result = visualizationCreateSchema.safeParse({ ...base, config: big });
    expect(result.error?.issues[0]?.path).toEqual(['config']);
    // Bytes, not characters (2-, 3- and 4-byte characters).
    const multi = { s: 'é'.repeat(VISUALIZATION_CONFIG_MAX_BYTES / 2) };
    expect(visualizationCreateSchema.safeParse({ ...base, config: multi }).success).toBe(false);
    const mixed = { s: '\u{1F600}ࠀ' };
    expect(visualizationCreateSchema.safeParse({ ...base, config: mixed }).success).toBe(true);
  });

  it('visualization update cannot change the type and needs a field', () => {
    expect(visualizationUpdateSchema.parse({ title: 'T' })).toEqual({ title: 'T' });
    expect(visualizationUpdateSchema.safeParse({}).success).toBe(false);
    expect(visualizationUpdateSchema.safeParse({ visualizerType: 'seg.otsu' }).success).toBe(false);
  });
});
