'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';

import { ApiError } from '../../lib/api-client';
import { createQueryClient, type ErrorHandlers } from '../../lib/query-client';
import { loginHref } from '../../lib/routes';
import { reportError, startErrorReporting } from '../../lib/sentry';
import { useToast } from '../ui/toast';

const browserNavigation: Pick<ErrorHandlers, 'redirectToLogin' | 'currentPath'> = {
  redirectToLogin: (next) => {
    window.location.assign(loginHref(next));
  },
  currentPath: () => `${window.location.pathname}${window.location.search}`,
};

/**
 * TanStack Query with the global API error handling: toast, login redirect and Sentry.
 * Must sit inside ToastProvider and NextIntlClientProvider.
 */
export function QueryProvider({
  children,
  navigation = browserNavigation,
}: {
  children: ReactNode;
  /** Replaced in tests, where jsdom cannot navigate. */
  navigation?: Pick<ErrorHandlers, 'redirectToLogin' | 'currentPath'>;
}) {
  const { toast } = useToast();
  const t = useTranslations('apiErrors');
  const [client] = useState(() =>
    createQueryClient({
      ...navigation,
      notify: (error) => {
        const code = error instanceof ApiError ? error.code : 'internal_error';
        toast({ variant: 'danger', title: t(code) });
      },
      report: reportError,
    }),
  );

  useEffect(() => {
    void startErrorReporting();
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
