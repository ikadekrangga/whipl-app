'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginRequestSchema } from '@whipl/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';

import { Button } from '../../components/ui/button';
import { ApiError, applyFieldErrors } from '../../lib/api-client';
import { FormAlert, FormField } from './auth-ui';
import { safeNextPath } from './next-path';
import { useLogin } from './use-auth';

export function LoginForm({ next }: { next: string | undefined }) {
  const t = useTranslations('auth');
  const tErrors = useTranslations('apiErrors');
  const router = useRouter();
  const login = useLogin();
  const form = useForm({
    resolver: zodResolver(loginRequestSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors } = form.formState;
  const fields = {
    email: form.register('email'),
    password: form.register('password'),
  };

  const onSubmit = form.handleSubmit((body) => {
    login.mutate(body, {
      onSuccess: () => {
        router.replace(safeNextPath(next));
        router.refresh();
      },
      onError: (error) => {
        applyFieldErrors(error, form.setError);
      },
    });
  });

  // One generic message for a wrong email or password (SECURITY_GUIDELINES.md §3).
  const failure =
    login.error instanceof ApiError && login.error.fieldErrors.length === 0
      ? tErrors(login.error.code)
      : undefined;

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="grid gap-5">
      {failure === undefined ? null : <FormAlert>{failure}</FormAlert>}
      <FormField
        id="login-email"
        type="email"
        label={t('fields.email')}
        autoComplete="username"
        inputMode="email"
        error={errors.email?.message}
        {...fields.email}
      />
      <FormField
        id="login-password"
        type="password"
        label={t('fields.password')}
        autoComplete="current-password"
        error={errors.password?.message}
        {...fields.password}
      />
      <Link
        href="/forgot-password"
        className="-my-2 inline-flex min-h-11 w-fit items-center text-sm text-accent underline-offset-4 hover:underline"
      >
        {t('login.forgot')}
      </Link>
      <Button type="submit" disabled={login.isPending} aria-busy={login.isPending}>
        {login.isPending ? t('pending') : t('login.submit')}
      </Button>
    </form>
  );
}
