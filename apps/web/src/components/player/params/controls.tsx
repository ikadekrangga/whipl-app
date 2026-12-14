'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { type DraftError, type DraftErrors, errorsUnder } from './draft';

export interface Option {
  value: string;
  label: string;
}

/** A native select with its visible label. */
export function SelectField({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid content-start gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 min-w-20 rounded-md border border-border-strong bg-surface px-2 text-base text-ink"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A titled group of controls: one matrix, kernel or structuring element. */
export function EditorFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="grid min-w-0 content-start gap-3">
      <legend className="mb-2 text-sm font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}

function useErrorText(): (error: DraftError) => string {
  const t = useTranslations('player.params.errors');
  return (error) => {
    if (error.code === 'range') return t('range', { min: error.min, max: error.max });
    return error.code === 'rule' ? error.message : t(error.code);
  };
}

/** Every distinct message at or below a path, announced when it appears. */
export function FieldErrors({
  id,
  errors,
  path,
}: {
  id: string;
  errors: DraftErrors;
  path: string;
}) {
  const text = useErrorText();
  const messages = [...new Set(errorsUnder(errors, path).map(text))];
  return (
    <div id={id} role="alert" className="text-sm font-medium text-danger empty:hidden">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}
