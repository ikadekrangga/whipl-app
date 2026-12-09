import type { ComponentProps, ReactNode } from 'react';

import { Input } from '../../components/ui/input';

/** The centred column every auth page uses. */
export function AuthCard({
  title,
  lead,
  children,
  footer,
}: {
  title: string;
  lead: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 sm:py-20">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-3 text-muted">{lead}</p>
      <div className="mt-8 rounded-lg border border-border bg-surface p-6 sm:p-8">{children}</div>
      {footer === undefined ? null : <div className="mt-6 text-sm text-muted">{footer}</div>}
    </div>
  );
}

/** A labelled input with its hint and error below it, wired up for screen readers. */
export function FormField({
  id,
  label,
  hint,
  error,
  ...inputProps
}: ComponentProps<'input'> & {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
}) {
  const describedBy = [
    hint === undefined ? '' : `${id}-hint`,
    error === undefined ? '' : `${id}-error`,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <Input
        id={id}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        {...inputProps}
      />
      {hint === undefined ? null : (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error === undefined ? null : (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A form-level message (e.g. wrong credentials), announced as soon as it appears. */
export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-danger border-l-4 bg-surface px-4 py-3 text-sm text-ink"
    >
      {children}
    </div>
  );
}
