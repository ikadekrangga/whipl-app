'use client';

import type { PublicVisualization } from '@whipl/shared';
import { TriangleAlertIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Skeleton } from '../../components/ui/skeleton';
import { reportError } from '../../lib/sentry';
import { usePlugin } from '../visualizer/use-plugin';
import { useLessonProgress } from './use-lesson-progress';

/** Where a visualizer will be; as tall as a small one, so the page barely moves. */
function VisualizerPlaceholder() {
  const t = useTranslations('lesson');
  return (
    <div role="status" className="grid gap-3 rounded-lg border border-border bg-surface p-4">
      <span className="sr-only">{t('loadingVisualizer')}</span>
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-72" />
      <Skeleton className="h-11" />
    </div>
  );
}

// The player and its editors are one chunk, loaded only on pages that show a visualizer.
const BuiltinVisualizer = dynamic(
  () => import('../visualizer/builtin-visualizer').then((module) => module.BuiltinVisualizer),
  { ssr: false, loading: VisualizerPlaceholder },
);

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex gap-3 rounded-lg border border-border bg-surface p-4">
      <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted" />
      <div>
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-1 text-muted">{body}</p>
      </div>
    </div>
  );
}

export class UnknownVisualizerError extends Error {
  override name = 'UnknownVisualizerError';
}

/** One of a lesson's visualizations (FR-02), with its plugin group loaded on demand. */
export function LessonVisualization({
  lessonId,
  visualization,
}: {
  lessonId: string;
  visualization: PublicVisualization;
}) {
  const t = useTranslations('lesson');
  const { visualizerType: type, config } = visualization;
  const state = usePlugin(type);
  const { start } = useLessonProgress(lessonId);

  useEffect(() => {
    if (state.status === 'unknown') {
      reportError(new UnknownVisualizerError(`unknown visualizer type "${type}"`));
    }
  }, [state.status, type]);

  switch (state.status) {
    case 'loading':
      return <VisualizerPlaceholder />;
    case 'unknown':
      return <Notice title={t('unavailableTitle')} body={t('unavailableBody', { type })} />;
    case 'failed':
      return <Notice title={t('failedTitle')} body={t('failedBody')} />;
    case 'ready':
      return (
        <BuiltinVisualizer
          type={type}
          config={config}
          title={visualization.title ?? state.plugin.title}
          onEnd={start}
          layout="stacked"
        />
      );
  }
}
