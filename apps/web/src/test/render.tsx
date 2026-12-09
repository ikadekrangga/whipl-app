import { render, type RenderResult } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';

import messages from '../../messages/id.json';
import { QueryProvider } from '../components/providers/query-provider';
import { ToastProvider } from '../components/ui/toast';
import { locale, timeZone } from '../lib/i18n/config';

/** Renders inside the app's providers (messages, toast, TanStack Query), as the root layout does. */
export function renderWithProviders(
  ui: ReactElement,
  navigation = { redirectToLogin: () => undefined, currentPath: () => '/' },
): RenderResult {
  return renderWithIntl(
    <ToastProvider>
      <QueryProvider navigation={navigation}>{ui}</QueryProvider>
    </ToastProvider>,
  );
}

/** Renders with the app's Indonesian messages, as the root layout does. */
export function renderWithIntl(ui: ReactElement): RenderResult {
  return render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
      {ui}
    </NextIntlClientProvider>,
  );
}
