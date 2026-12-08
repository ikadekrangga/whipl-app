import { Injectable } from '@nestjs/common';
import type { AdminLesson, LessonCreate, LessonUpdate } from '@whipl/shared';
import { registry } from '@whipl/visualizer-engine';

import { AppError } from '../../../common/errors/app-error.js';
import type { Actor } from '../../../common/http/audit-context.js';
import { TransactionRunner, type Tx } from '../../../infra/prisma/transaction.js';
import { AuditService } from '../../audit/audit.service.js';
import { assertUpdated, assertVersion } from '../../catalog/admin/versioning.js';
import { ContentInvalidation } from '../../catalog/content-invalidation.service.js';
import {
  type LessonChange,
  LessonsAdminRepository,
  type LessonWithSeries,
  type LessonWithVisualizations,
} from './lessons.admin.repository.js';

const toAdminLesson = (l: LessonWithVisualizations): AdminLesson => ({
  id: l.id,
  seriesId: l.seriesId,
  slug: l.slug,
  title: l.title,
  summary: l.summary,
  contentMd: l.contentMd,
  estimatedMinutes: l.estimatedMinutes,
  orderIndex: l.orderIndex,
  status: l.status,
  version: l.version,
  publishedAt: l.publishedAt?.toISOString() ?? null,
  updatedAt: l.updatedAt.toISOString(),
  visualizations: l.visualizations,
});

/**
 * Why a lesson cannot be published (API_SPECIFICATION.md §4.5): empty content, or a
 * visualization whose type is unknown or whose config no longer passes its configSchema.
 */
export function publishProblems(
  lesson: LessonWithVisualizations,
): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = [];
  if (lesson.contentMd.trim() === '') {
    problems.push({ path: 'contentMd', message: 'Konten lesson tidak boleh kosong' });
  }
  lesson.visualizations.forEach((v, i) => {
    if (!registry.has(v.visualizerType)) {
      problems.push({
        path: `visualizations.${i}.visualizerType`,
        message: 'Visualizer type tidak dikenal',
      });
      return;
    }
    const result = registry.get(v.visualizerType).configSchema.safeParse(v.config);
    if (!result.success) {
      for (const issue of result.error.issues) {
        problems.push({
          path: ['visualizations', i, 'config', ...issue.path].map(String).join('.'),
          message: issue.message,
        });
      }
    }
  });
  return problems;
}

/** Lesson CMS. Writes and audit share a transaction; invalidation runs after commit. */
@Injectable()
export class LessonsAdminService {
  constructor(
    private readonly lessons: LessonsAdminRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly invalidation: ContentInvalidation,
  ) {}

  async get(id: string): Promise<AdminLesson> {
    const lesson = await this.lessons.findDetail(id);
    if (lesson === null) throw new AppError('not_found');
    return toAdminLesson(lesson);
  }

  /** A draft at the end of the series; 409 slug_taken for a slug used in the same series. */
  async create(actor: Actor, body: LessonCreate): Promise<AdminLesson> {
    const lesson = await this.transactions.run(async (tx) => {
      const series = await this.lessons.findSeries(body.seriesId, tx);
      if (series === null) {
        throw new AppError('validation_failed', {
          detail: 'Series tidak ditemukan.',
          errors: [{ path: 'seriesId', message: 'Series tidak ditemukan' }],
        });
      }
      const created = await this.lessons.create(
        {
          ...body,
          orderIndex: await this.lessons.nextOrderIndex(series.id, tx),
          createdById: actor.actorId,
        },
        tx,
      );
      await this.audit.record(tx, {
        ...actor,
        action: 'lesson.create',
        entityType: 'lesson',
        entityId: created.id,
        metadata: { slug: created.slug, seriesSlug: series.slug },
      });
      return created;
    });
    return toAdminLesson({ ...lesson, visualizations: [] });
  }

  async update(actor: Actor, id: string, body: LessonUpdate): Promise<AdminLesson> {
    const { version, ...fields } = body;
    return this.change(actor, id, version, 'lesson.update', () => ({ ...fields }), {
      fields: Object.keys(fields),
    });
  }

  /** 422 with the failing paths when the content is empty or a config is invalid. */
  async publish(actor: Actor, id: string, version: number): Promise<AdminLesson> {
    return this.change(actor, id, version, 'lesson.publish', (current) => {
      const problems = publishProblems(current);
      if (problems.length > 0) {
        throw new AppError('validation_failed', {
          detail: 'Lesson belum bisa diterbitkan.',
          errors: problems,
        });
      }
      return { status: 'published', publishedAt: current.publishedAt ?? new Date() };
    });
  }

  async archive(actor: Actor, id: string, version: number): Promise<AdminLesson> {
    return this.change(actor, id, version, 'lesson.archive', () => ({ status: 'archived' }));
  }

  private async change(
    actor: Actor,
    id: string,
    version: number,
    action: string,
    build: (current: LessonWithSeries, tx: Tx) => Partial<LessonChange>,
    metadata: Record<string, string[]> = {},
  ): Promise<AdminLesson> {
    const lesson = await this.transactions.run(async (tx) => {
      const current = await this.lessons.findDetail(id, tx);
      assertVersion(current, version);
      const change = build(current, tx);
      assertUpdated(
        await this.lessons.updateVersioned(
          id,
          version,
          { ...change, updatedById: actor.actorId },
          tx,
        ),
      );
      const updated = await this.lessons.findDetail(id, tx);
      if (updated === null) throw new AppError('not_found');
      await this.audit.record(tx, {
        ...actor,
        action,
        entityType: 'lesson',
        entityId: id,
        metadata: { slug: updated.slug, seriesSlug: updated.series.slug, ...metadata },
      });
      return updated;
    });
    await this.invalidation.seriesChanged([lesson.series.slug], [lesson.id]);
    return toAdminLesson(lesson);
  }
}
