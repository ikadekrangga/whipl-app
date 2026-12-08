import type { ReactNode } from 'react';

/** Shared body of the 404 and 500 pages. */
export function ErrorView({
  code,
  title,
  body,
  actions,
}: {
  code: string;
  title: string;
  body: string;
  actions: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-(--whipl-width-prose) flex-col items-start px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-mono text-sm text-muted">{code}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">{body}</p>
      <div className="mt-8 flex flex-wrap gap-3">{actions}</div>
    </div>
  );
}
