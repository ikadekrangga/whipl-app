'use client';

import { useQuery } from '@tanstack/react-query';
import { progressOverviewSchema } from '@whipl/shared';

import { apiRequest } from '../../lib/api-client';
import { queryKeys } from '../../lib/query-client';
import { useSession } from '../auth/use-auth';

/** The signed-in user's progress; no data for a visitor, who causes no request. */
export function useProgress() {
  const session = useSession();
  return useQuery({
    queryKey: queryKeys.me.progress(),
    queryFn: ({ signal }) => apiRequest('/me/progress', { schema: progressOverviewSchema, signal }),
    enabled: session.data != null,
  });
}
