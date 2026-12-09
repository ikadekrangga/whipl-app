import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils';

/** A text field; label it with a visible <label htmlFor>. aria-invalid turns the edge red. */
export function Input({ className, type = 'text', ...props }: ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-11 w-full min-w-0 rounded-md border border-border-strong bg-surface px-3 text-base text-ink transition-colors placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger',
        className,
      )}
      {...props}
    />
  );
}
