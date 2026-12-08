import { cellStateMarkers, cellStates } from '@whipl/ui-tokens';
import { useTranslations } from 'next-intl';

import { CellSwatch } from '../components/ui/cell-swatch';

export const dynamic = 'force-static';

const sampleValues = [7, 3, 0, 5, 1, 0] as const;

export default function HomePage() {
  const t = useTranslations('home');
  return (
    <div className="mx-auto max-w-content px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
        {t('title')}
      </h1>
      <p className="mt-4 max-w-(--whipl-width-prose) text-lg leading-relaxed text-muted">
        {t('lead')}
      </p>

      <section aria-labelledby="legenda" className="mt-12">
        <h2 id="legenda" className="text-xl font-semibold">
          {t('legendTitle')}
        </h2>
        <p className="mt-2 max-w-(--whipl-width-prose) text-muted">{t('legendLead')}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cellStates.map((state, i) => (
            <li
              key={state}
              className="flex items-center gap-4 rounded-lg border border-border bg-surface p-3"
            >
              <CellSwatch state={state} value={sampleValues[i] ?? 0} />
              <span>
                <span className="block font-medium">{t(`states.${state}`)}</span>
                <span className="block text-sm text-muted">
                  <code className="font-mono">{state}</code>
                  {' · '}
                  {t(`markers.${cellStateMarkers[state]}`)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
