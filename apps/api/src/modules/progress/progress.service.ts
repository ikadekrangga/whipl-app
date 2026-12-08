import { Injectable } from '@nestjs/common';
import type { LessonProgress, ProgressOverview, ProgressStatus } from '@whipl/shared';

import { AppError } from '../../common/errors/app-error.js';
import { type LessonProgressRow, ProgressRepository } from './progress.repository.js';

const toLessonProgress = (row: LessonProgressRow): LessonProgress => ({
  lessonId: row.lessonId,
  status: row.status,
  completedAt: row.completedAt?.toISOString() ?? null,
});

/** FR-06: progress per lesson; not_started has no row. */
@Injectable()
export class ProgressService {
  constructor(private readonly progress: ProgressRepository) {}

  async overview(userId: string): Promise<ProgressOverview> {
    const [lessons, series] = await Promise.all([
      this.progress.listLessons(userId),
      this.progress.listSeries(userId),
    ]);
    return { lessons: lessons.map(toLessonProgress), series };
  }

  /** completed → in_progress is ignored (200, still completed). 404 for an unpublished lesson. */
  async set(userId: string, lessonId: string, status: ProgressStatus): Promise<LessonProgress> {
    const row = await this.progress.upsert(userId, lessonId, status);
    if (row === null) throw new AppError('not_found');
    return toLessonProgress(row);
  }

  reset(userId: string, lessonId: string): Promise<void> {
    return this.progress.delete(userId, lessonId);
  }
}
