'use client';

import { ChevronDownIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useLogout, useSession } from '../../features/auth/use-auth';
import { Button } from '../ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Skeleton } from '../ui/skeleton';

const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password'];

/**
 * "Masuk" for visitors; the user's name with an account menu once signed in. More entries
 * (dashboard, snippets, settings, studio) join the menu together with their pages.
 */
export function AccountMenu() {
  const t = useTranslations('auth.account');
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();
  const logout = useLogout();

  if (session.isPending) return <Skeleton className="h-11 w-24" />;

  const user = session.data ?? null;
  if (user === null) {
    // Return here after login, except from the auth pages themselves.
    const next = AUTH_PAGES.includes(pathname) ? undefined : pathname;
    return (
      <Button asChild variant="outline">
        <Link href={next === undefined ? '/login' : `/login?next=${encodeURIComponent(next)}`}>
          {t('login')}
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label={t('menu', { name: user.displayName })}>
          <span className="max-w-40 truncate">{user.displayName}</span>
          <ChevronDownIcon aria-hidden="true" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          disabled={logout.isPending}
          onSelect={() => {
            logout.mutate(undefined, {
              onSettled: () => {
                router.push('/');
                router.refresh();
              },
            });
          }}
        >
          {t('logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
