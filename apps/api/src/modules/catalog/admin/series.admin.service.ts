import { Injectable } from '@nestjs/common';
import type {
  AdminSeries,
  AdminSeriesDetail,
  AdminSeriesListQuery,
  AdminSeriesPage,
  ReorderLessons,
  SeriesCreate,
  SeriesUpdate,
} from '@whipl/shared';

import { AppError } from '../../../common/errors/app-error.js';
import type { Actor } from '../../../common/http/audit-context.js';
import type { Series } from '../../../generated/prisma/client.js';
import { TransactionRunner, type Tx } from '../../../infra/prisma/transaction.js';
import { AuditService } from '../../audit/audit.service.js';
import { ContentInvalidation } from '../content-invalidation.service.js';
import {
  type SeriesChange,
  SeriesAdminRepository,
  type SeriesWithLessons,
} from './series.admin.repository.js';
import { assertUpdated, assertVersion } from './versioning.js';

export const toAdminSeries = (s: Series): AdminSeries => ({
  id: s.id,
  categoryId: s.categoryId,
  slug: s.slug,
  title: s.title,
  summary: s.summary,
  descriptionMd: s.descriptionMd,
  difficulty: s.difficulty,
  orderIndex: s.orderIndex,
  status: s.status,
  version: s.version,
  publishedAt: s.publishedAt?.toISOString() ?? null,
  updatedAt: s.updatedAt.toISOString(),
});

const toDetail = (s: SeriesWithLessons): AdminSeriesDetail => ({
  ...toAdminSeries(s),
  lessons: s.lessons,
});

/** Series CMS: CRUD, publish rules, lesson order. Invalidation runs after commit. */
@Injectable()
export class SeriesAdminService {
  constructor(
    private readonly series: SeriesAdminRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
    private readonly invalidation: ContentInvalidation,
  ) {}

  async list(query: AdminSeriesListQuery): Promise<AdminSeriesPage> {
    const rows = await this.series.list(query);
    const page = rows.slice(0, query.limit);
    return {
      items: page.map(toAdminSeries),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async get(id: string): Promise<AdminSeriesDetail> {
    const series = await this.series.findWithLessons(id);
    if (series === null) throw new AppError('not_found');
    return toDetail(series);
  }

  /** New series start as drafts: nothing public changes. */
  async create(actor: Actor, body: SeriesCreate): Promise<AdminSeries> {
    const created = await this.transactions.run(async (tx) => {
      const series = await this.series.create({ ...body, createdById: actor.actorId }, tx);
      await this.audit.record(tx, {
        ...actor,
        action: 'series.create',
        entityType: 'series',
        entityId: series.id,
        metadata: { slug: series.slug },
      });
      return series;
    });
    return toAdminSeries(created);
  }

  async update(actor: Actor, id: string, body: SeriesUpdate): Promise<AdminSeries> {
    const { version, ...fields } = body;
    return this.change(actor, id, version, 'series.update', () => ({ ...fields }), {
      fields: Object.keys(fields),
    });
  }

  /** Needs at least one published lesson (422 otherwise). */
  async publish(actor: Actor, id: string, version: number): Promise<AdminSeries> {
    return this.change(actor, id, version, 'series.publish', async (current, tx) => {
      if ((await this.series.countPublishedLessons(id, tx)) === 0) {
        throw new AppError('validation_failed', {
          detail: 'Series baru bisa diterbitkan setelah minimal satu lesson terbit.',
        });
      }
      return { status: 'published', publishedAt: current.publishedAt ?? new Date() };
    });
  }

  async archive(actor: Actor, id: string, version: number): Promise<AdminSeries> {
    return this.change(actor, id, version, 'series.archive', () => ({ status: 'archived' }));
  }

  /** `lessonIds` must list every lesson of the series exactly once (422 otherwise). */
  async reorderLessons(actor: Actor, id: string, body: ReorderLessons): Promise<AdminSeriesDetail> {
    const series = await this.transactions.run(async (tx) => {
      const current = await this.series.findById(id, tx);
      if (current === null) throw new AppError('not_found');
      const existing = new Set(await this.series.lessonIds(id, tx));
      const same =
        existing.size === body.lessonIds.length && body.lessonIds.every((l) => existing.has(l));
      if (!same) {
        throw new AppError('validation_failed', {
          detail: 'lessonIds harus berisi semua lesson series ini, masing-masing satu kali.',
          errors: [{ path: 'lessonIds', message: 'Tidak sama dengan daftar lesson series' }],
        });
      }
      await this.series.setLessonOrder(id, body.lessonIds, tx);
      await this.audit.record(tx, {
        ...actor,
        action: 'series.reorder_lessons',
        entityType: 'series',
        entityId: id,
        metadata: { slug: current.slug, lessonIds: body.lessonIds },
      });
      return this.series.findWithLessons(id, tx);
    });
    if (series === null) throw new AppError('not_found');
    await this.invalidation.seriesChanged([series.slug]);
    return toDetail(series);
  }

  /** Versioned update + audit in one transaction; cache invalidation after commit. */
  private async change(
    actor: Actor,
    id: string,
    version: number,
    action: string,
    build: (current: Series, tx: Tx) => Partial<SeriesChange> | Promise<Partial<SeriesChange>>,
    metadata: Record<string, string[]> = {},
  ): Promise<AdminSeries> {
    const { before, after } = await this.transactions.run(async (tx) => {
      const current = await this.series.findById(id, tx);
      assertVersion(current, version);
      const change = await build(current, tx);
      assertUpdated(
        await this.series.updateVersioned(
          id,
          version,
          { ...change, updatedById: actor.actorId },
          tx,
        ),
      );
      const updated = await this.series.findById(id, tx);
      if (updated === null) throw new AppError('not_found');
      await this.audit.record(tx, {
        ...actor,
        action,
        entityType: 'series',
        entityId: id,
        metadata: { slug: updated.slug, ...metadata },
      });
      return { before: current, after: updated };
    });
    await this.invalidation.seriesChanged([before.slug, after.slug]);
    return toAdminSeries(after);
  }
}
