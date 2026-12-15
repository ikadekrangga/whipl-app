'use client';

import { XIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Toast as ToastPrimitive } from 'radix-ui';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';

import { cn } from '../../lib/utils';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: 'default' | 'danger';
  /** One button in the toast, e.g. "Coba lagi"; pressing it also closes the toast. */
  action?: { label: string; onClick: () => void };
}

interface ToastItem extends ToastOptions {
  id: number;
}

const ToastContext = createContext<((options: ToastOptions) => void) | null>(null);

/** Shows a notification; screen readers announce it (polite, or assertive for danger). */
export function useToast(): { toast: (options: ToastOptions) => void } {
  const toast = useContext(ToastContext);
  if (toast === null) throw new Error('useToast must be used inside <ToastProvider>');
  return { toast };
}

let nextId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('ui');
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((options: ToastOptions) => {
    nextId += 1;
    setItems((current) => [...current, { ...options, id: nextId }]);
  }, []);
  const remove = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);
  const value = useMemo(() => toast, [toast]);

  return (
    <ToastContext.Provider value={value}>
      <ToastPrimitive.Provider label={t('notifications')} duration={6000}>
        {children}
        {items.map((item) => (
          <ToastPrimitive.Root
            key={item.id}
            type={item.variant === 'danger' ? 'foreground' : 'background'}
            onOpenChange={(open) => {
              if (!open) remove(item.id);
            }}
            className={cn(
              'relative grid gap-1 rounded-md border border-border bg-surface p-4 pr-14 text-ink shadow-md',
              item.variant === 'danger' && 'border-l-4 border-l-danger',
            )}
          >
            <ToastPrimitive.Title className="font-medium">{item.title}</ToastPrimitive.Title>
            {item.description === undefined ? null : (
              <ToastPrimitive.Description className="text-sm text-muted">
                {item.description}
              </ToastPrimitive.Description>
            )}
            {item.action === undefined ? null : (
              <ToastPrimitive.Action
                altText={item.action.label}
                onClick={item.action.onClick}
                className="mt-2 inline-flex min-h-11 w-fit items-center rounded-md border border-border-strong px-4 font-medium text-ink hover:bg-subtle"
              >
                {item.action.label}
              </ToastPrimitive.Action>
            )}
            <ToastPrimitive.Close
              aria-label={t('dismissNotification')}
              className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
            >
              <XIcon aria-hidden="true" className="size-4" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed right-0 bottom-0 z-50 m-4 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 outline-none" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
}
