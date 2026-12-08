import { Injectable } from '@nestjs/common';
import type { ProgressStatus } from '@whipl/shared';

import { BaseRepository } from '../../infra/prisma/base.repository.js';
import type { Tx } from '../../infra/prisma/transaction.js';

export interface LessonProgressRow {
  lessonId: string;
  status: ProgressStatus;
  completedAt: Date | null;
}

export interface SeriesProgressRow {
  seriesId: string;
  completed: number;
  total: number;
}

/** lesson_progress of one user; only lessons visible on the public site count. */
@Injectable()
export class ProgressRepository extends BaseRepository {
  /**
   * One upsert (DATABASE_DESIGN.md §3.8): the status only goes up, so completed stays
   * completed and keeps its completedAt. No row when the lesson or its series is not
   * published.
   */
  async upsert(
    userId: string,
    lessonId: string,
    status: ProgressStatus,
    tx?: Tx,
  ): Promise<LessonProgressRow | null> {
    const rows = await this.db(tx).$queryRaw<LessonProgressRow[]>`
      INSERT INTO lesson_progress (user_id, lesson_id, status, completed_at)
      SELECT ${userId}::uuid, l.id, ${status}::progress_status,
             CASE WHEN ${status} = 'completed' THEN now() END
      FROM lessons l
      JOIN series s ON s.id = l.series_id
      WHERE l.id = ${lessonId}::uuid AND l.status = 'published' AND s.status = 'published'
      ON CONFLICT (user_id, lesson_id) DO UPDATE SET
        status = CASE WHEN lesson_progress.status = 'completed'
                      THEN lesson_progress.status ELSE EXCLUDED.status END,
        completed_at = COALESCE(lesson_progress.completed_at, EXCLUDED.completed_at),
        updated_at = now()
      RETURNING lesson_id AS "lessonId", status::text AS status, completed_at AS "completedAt"`;
    return rows[0] ?? null;
  }

  async delete(userId: string, lessonId: string, tx?: Tx): Promise<void> {
    await this.db(tx).lessonProgress.deleteMany({ where: { userId, lessonId } });
  }

  listLessons(userId: string, tx?: Tx): Promise<LessonProgressRow[]> {
    return this.db(tx).lessonProgress.findMany({
      where: {
        userId,
        lesson: { status: 'published', series: { status: 'published' } },
      },
      orderBy: { updatedAt: 'desc' },
      select: { lessonId: true, status: true, completedAt: true },
    });
  }

  /** completed/total per series in one query, for the series the user has progress in. */
  listSeries(userId: string, tx?: Tx): Promise<SeriesProgressRow[]> {
    return this.db(tx).$queryRaw<SeriesProgressRow[]>`
      SELECT s.id AS "seriesId",
             count(p.lesson_id) FILTER (WHERE p.status = 'completed')::int AS completed,
             count(*)::int AS total
      FROM series s
      JOIN lessons l ON l.series_id = s.id AND l.status = 'published'
      LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.user_id = ${userId}::uuid
      WHERE s.status = 'published'
      GROUP BY s.id
      HAVING count(p.lesson_id) > 0
      ORDER BY s.order_index, s.id`;
  }
}
