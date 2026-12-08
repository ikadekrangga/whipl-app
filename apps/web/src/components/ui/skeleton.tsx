import type { ComponentProps } from 'react';

import { cn } from '../../lib/utils';

/** Loading placeholder; hidden from screen readers (announce loading on the region instead). */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn('animate-pulse rounded-md bg-subtle', className)}
      {...props}
    />
  );
}
