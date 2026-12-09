import './globals.css';

import type { Metadata, Viewport } from 'next';
import { DM_Mono, Funnel_Sans } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { MAIN_CONTENT_ID, SiteHeader } from '../components/layout/site-header';
import { SiteFooter } from '../components/layout/site-footer';
import { QueryProvider } from '../components/providers/query-provider';
import { ToastProvider } from '../components/ui/toast';
import { TooltipProvider } from '../components/ui/tooltip';
import { locale } from '../lib/i18n/config';

// Self-hosted by next/font: downloaded at build time, served from our own origin.
const sans = Funnel_Sans({ subsets: ['latin'], variable: '--font-sans-loaded', display: 'swap' });
const mono = DM_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-mono-loaded',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return {
    title: { default: t('title'), template: t('titleTemplate') },
    description: t('description'),
  };
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#eef0f3' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1114' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={locale} className={`${sans.variable} ${mono.variable}`}>
      <body>
        <NextIntlClientProvider>
          <TooltipProvider>
            <ToastProvider>
              <QueryProvider>
                <SiteHeader />
                <main id={MAIN_CONTENT_ID} tabIndex={-1} className="flex-1 outline-none">
                  {children}
                </main>
                <SiteFooter />
              </QueryProvider>
            </ToastProvider>
          </TooltipProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
