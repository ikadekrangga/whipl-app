'use client';

import type { Frame, Trace } from '@whipl/visualizer-engine';
import { useTranslations } from 'next-intl';
import { type ReactNode, useLayoutEffect, useRef } from 'react';

import { cn } from '../../lib/utils';

function Panel({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-label={title} className={cn('grid min-w-0 content-start gap-2', className)}>
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Pseudocode with the frame's line marked by colour, a ▶ marker and aria-current. The list
 * scrolls itself (never the page) to keep that line in view.
 */
export function CodePanel({ code, line }: { code: readonly string[]; line: number | null }) {
  const t = useTranslations('player.code');
  const listRef = useRef<HTMLOListElement>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current]');
    if (!list || !active) return;
    const top = active.offsetTop - list.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + active.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + active.offsetHeight - list.clientHeight;
    }
  }, [line]);

  return (
    <Panel title={t('title')}>
      <ol
        ref={listRef}
        className="max-h-80 overflow-auto rounded-md border border-border bg-surface py-1 font-mono text-sm"
      >
        {code.map((text, i) => {
          const number = i + 1;
          const active = number === line;
          return (
            <li
              key={i}
              aria-current={active ? 'step' : undefined}
              className={cn(
                'grid grid-cols-[1.25rem_2ch_1fr] gap-2 px-2 py-0.5',
                active && 'bg-cell-current-fill font-semibold text-ink',
              )}
            >
              <span aria-hidden="true" className="text-cell-current-mark">
                {active ? '▶' : ''}
              </span>
              <span aria-hidden="true" className="text-right text-muted tabular-nums">
                {number}
              </span>
              <span className="whitespace-pre-wrap">
                {text}
                {active ? <span className="sr-only">{` (${t('current')})`}</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

export function VarsPanel({ frame }: { frame: Frame | undefined }) {
  const t = useTranslations('player.vars');
  const entries = [...Object.entries(frame?.vars ?? {}), ...Object.entries(frame?.summaries ?? {})];
  return (
    <Panel title={t('title')}>
      {entries.length === 0 ? (
        <p className="text-sm text-muted">{t('empty')}</p>
      ) : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-sm">
          {entries.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted">{name}</dt>
              <dd className="break-all text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  );
}

/** Phase and narration. Announced politely when stepping; silent while playing, so screen readers are not flooded. */
export function NarrationPanel({ frame, playing }: { frame: Frame | undefined; playing: boolean }) {
  const t = useTranslations('player.narration');
  return (
    <Panel title={t('title')}>
      <p aria-live={playing ? 'off' : 'polite'} className="min-h-12 text-base text-ink">
        {frame?.phase === undefined ? null : (
          <span className="mr-2 rounded-sm bg-subtle px-1.5 py-0.5 text-sm font-medium">
            {frame.phase}
          </span>
        )}
        {frame?.narration ?? <span className="text-muted">{t('empty')}</span>}
      </p>
    </Panel>
  );
}

export function ConsolePanel({ trace, frame }: { trace: Trace; frame: Frame | undefined }) {
  const t = useTranslations('player.console');
  const stopped = trace.status === 'ok' ? null : trace.status;
  return (
    <Panel title={t('title')}>
      {stopped === null ? null : (
        <div
          role="status"
          className="rounded-md border border-danger bg-danger/10 px-3 py-2 text-sm text-ink"
        >
          <p className="font-medium">{t(stopped)}</p>
          {trace.error === undefined ? null : (
            <p className="font-mono text-xs">{`${trace.error.type}: ${trace.error.message}`}</p>
          )}
        </div>
      )}
      {frame?.stdout === undefined || frame.stdout === '' ? (
        <p className="text-sm text-muted">{t('empty')}</p>
      ) : (
        <pre className="max-h-48 overflow-auto rounded-md bg-subtle p-2 font-mono text-sm whitespace-pre-wrap text-ink">
          {frame.stdout}
        </pre>
      )}
    </Panel>
  );
}
