import type {
  AuditLogListQuery,
  SeriesListQuery,
  AdminUserListQuery,
  SearchQuery,
  SnippetListQuery,
} from '@whipl/shared';
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { ApiError } from './api-error';
import { isPrivatePath } from './routes';

declare module '@tanstack/react-query' {
  interface Register {
    defaultError: Error;
    /** `toast: false` when the caller shows the error itself (e.g. a form's own message). */
    mutationMeta: { toast?: boolean };
  }
}

/** Query keys per API domain; invalidate a whole domain with its `all` key. */
export const queryKeys = {
  catalog: {
    all: ['catalog'] as const,
    categories: () => ['catalog', 'categories'] as const,
    seriesList: (query: SeriesListQuery = {}) => ['catalog', 'series', 'list', query] as const,
    series: (slug: string) => ['catalog', 'series', 'detail', slug] as const,
    lesson: (seriesSlug: string, lessonSlug: string) =>
      ['catalog', 'lesson', seriesSlug, lessonSlug] as const,
  },
  search: (query: SearchQuery) => ['search', query] as const,
  me: {
    all: ['me'] as const,
    session: () => ['me', 'session'] as const,
    progress: () => ['me', 'progress'] as const,
    snippets: (query: SnippetListQuery) => ['me', 'snippets', 'list', query] as const,
    snippet: (id: string) => ['me', 'snippets', 'detail', id] as const,
  },
  admin: {
    all: ['admin'] as const,
    users: (query: AdminUserListQuery) => ['admin', 'users', query] as const,
    auditLogs: (query: AuditLogListQuery) => ['admin', 'audit-logs', query] as const,
  },
} as const;

export interface ErrorHandlers {
  /** Shows the global error toast. */
  notify: (error: Error) => void;
  /** Leaves for the login page, returning to `next` afterwards. */
  redirectToLogin: (next: string) => void;
  /** Current path with query string. */
  currentPath: () => string;
  /** Sends an unexpected error to the error tracker. */
  report: (error: Error) => void;
}

/** 4xx answers are final; retrying only repeats them. */
function shouldRetry(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

/**
 * The app's QueryClient with one place for API errors:
 * - 401 on a private page → login, then back here;
 * - server and unexpected errors → error tracker;
 * - failed mutations, and refetches of data already on screen → toast. A failed first load is
 *   shown by the component itself, and 422 field errors by the form.
 */
export function createQueryClient(handlers: ErrorHandlers): QueryClient {
  const handle = (error: Error, toast: boolean): void => {
    if (error instanceof ApiError && error.status === 401) {
      const path = handlers.currentPath();
      if (isPrivatePath(path)) {
        handlers.redirectToLogin(path);
        return;
      }
    }
    if (!(error instanceof ApiError) || error.status >= 500 || error.code === 'invalid_response') {
      handlers.report(error);
    }
    if (toast) handlers.notify(error);
  };

  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        handle(error, query.state.data !== undefined);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        const formHandles = error instanceof ApiError && error.fieldErrors.length > 0;
        handle(error, mutation.meta?.toast !== false && !formHandles);
      },
    }),
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry },
      mutations: { retry: false },
    },
  });
}
