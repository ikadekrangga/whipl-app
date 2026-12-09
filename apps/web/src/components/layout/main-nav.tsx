'use client';

import { MenuIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { navItems } from './nav-items';

/** Links inline from 640px; a menu button below that. The current page has aria-current. */
export function MainNav() {
  const t = useTranslations('layout');
  const pathname = usePathname();
  const current = (href: string) => (href === pathname ? 'page' : undefined);

  return (
    <nav aria-label={t('mainNav')}>
      <ul className="hidden items-center gap-1 sm:flex">
        {navItems.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current(item.href)}
              className={cn(
                'inline-flex h-11 items-center rounded-md px-3 text-muted transition-colors hover:bg-subtle hover:text-ink',
                'aria-[current=page]:text-ink aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8',
              )}
            >
              {t(`nav.${item.key}`)}
            </Link>
          </li>
        ))}
      </ul>
      <div className="sm:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t('openMenu')}>
              <MenuIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {navItems.map((item) => (
              <DropdownMenuItem key={item.href} asChild>
                <Link href={item.href} aria-current={current(item.href)}>
                  {t(`nav.${item.key}`)}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  );
}
