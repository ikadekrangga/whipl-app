'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { lessonProgressSchema, type ProgressOverview, type ProgressStatus } from '@whipl/shared';
import { useRef } from 'react';

import { apiRequest } from '../../lib/api-client';
import { queryKeys } from '../../lib/query-client';
import { useSession } from '../auth/use-auth';
import { useProgress } from '../progress/use-progress';

/** The overview with one lesson's new status; completed stays completed (as in the API). */
export function withLessonStatus(
  overview: ProgressOverview,
  lessonId: string,
  status: ProgressStatus,
): ProgressOverview {
  const others = overview.lessons.filter((item) => item.lessonId !== lessonId);
  const current = overview.lessons.find((item) => item.lessonId === lessonId);
  if (current?.status === 'completed') return overview;
  const completedAt = status === 'completed' ? new Date().toISOString() : null;
  return { ...overview, lessons: [{ lessonId, status, completedAt }, ...others] };
}

/**
 * A lesson's progress for the signed-in user (PRD.md FR-06): `start` records in_progress once,
 * silently; `complete` updates the screen at once and rolls back when saving fails.
 */
export function useLessonProgress(lessonId: string) {
  const session = useSession();
  const progress = useProgress();
  const queryClient = useQueryClient();
  const key = queryKeys.me.progress();
  const status = progress.data?.lessons.find((item) => item.lessonId === lessonId)?.status;

  const mutation = useMutation({
    mutationFn: (next: ProgressStatus) =>
      apiRequest(`/me/progress/${lessonId}`, {
        method: 'PUT',
        body: { status: next },
        schema: lessonProgressSchema,
      }),
    // The caller shows its own message, with a retry button.
    meta: { toast: false },
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<ProgressOverview>(key);
      if (previous !== undefined) {
        queryClient.setQueryData(key, withLessonStatus(previous, lessonId, next));
      }
      return { previous };
    },
    onError: (_error, _next, context) => {
      if (context?.previous !== undefined) queryClient.setQueryData(key, context.previous);
    },
    // Series percentages are counted by the API.
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const started = useRef(false);
  const signedIn = session.data != null;

  return {
    /** undefined: not started (or unknown yet). */
    status,
    /** null while the session check runs. */
    signedIn: session.isPending ? null : signedIn,
    saving: mutation.isPending,
    /** Playback reached the end of a visualizer: in progress, unless already recorded. */
    start: () => {
      if (!signedIn || !progress.isSuccess || status !== undefined || started.current) return;
      started.current = true;
      mutation.mutate('in_progress');
    },
    complete: (options: { onError: () => void }) => {
      mutation.mutate('completed', { onError: options.onError });
    },
  };
}
