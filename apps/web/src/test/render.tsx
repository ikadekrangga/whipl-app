import { render, type RenderResult } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';

import messages from '../../messages/id.json';
import { locale, timeZone } from '../lib/i18n/config';

/** Renders with the app's Indonesian messages, as the root layout does. */
export function renderWithIntl(ui: ReactElement): RenderResult {
  return render(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
      {ui}
    </NextIntlClientProvider>,
  );
}
