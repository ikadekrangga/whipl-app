'use client';

import { CheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '../../lib/utils';
import { useProgress } from '../progress/use-progress';

/**
 * One cell per lesson, filled as lessons are completed. The server renders the empty cells and
 * an empty label line, so a user's progress appears without moving the page.
 */
export function SeriesProgress({
  seriesId,
  lessonCount,
}: {
  seriesId: string;
  lessonCount: number;
}) {
  const t = useTranslations('catalog');
  const progress = useProgress().data?.series.find((item) => item.seriesId === seriesId);
  const completed = progress?.completed ?? 0;
  const percent =
    progress === undefined || progress.total === 0
      ? null
      : Math.round((progress.completed / progress.total) * 100);

  return (
    <div className="grid gap-1.5">
      <p className="flex h-5 items-center justify-between text-sm text-muted">
        <span>{t('lessonCount', { count: lessonCount })}</span>
        {percent === null ? null : (
          <span className="font-medium text-ink">{t('progress', { percent })}</span>
        )}
      </p>
      <div aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: lessonCount }, (_, i) => (
          <span
            key={i}
            className={cn('h-2 flex-1 rounded-xs', i < completed ? 'bg-accent' : 'bg-border')}
          />
        ))}
      </div>
    </div>
  );
}

/** The lesson's number, replaced by a check once it is completed; a dashed edge while started. */
export function LessonMarker({ lessonId, number }: { lessonId: string; number: number }) {
  const t = useTranslations('catalog');
  const status = useProgress().data?.lessons.find((item) => item.lessonId === lessonId)?.status;

  return (
    <span
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-sm border font-mono tabular-nums',
        status === 'completed'
          ? 'border-cell-written-mark bg-cell-written-fill text-cell-written-mark'
          : 'border-border-strong bg-surface text-ink',
        status === 'in_progress' && 'border-2 border-dashed border-cell-window-mark',
      )}
    >
      {status === 'completed' ? (
        <CheckIcon aria-hidden="true" strokeWidth={3} className="size-5" />
      ) : (
        number
      )}
      {status === undefined ? null : <span className="sr-only">{t(`status.${status}`)}</span>}
    </span>
  );
}
