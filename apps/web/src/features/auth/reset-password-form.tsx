'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PASSWORD_MIN_LENGTH, resetPasswordRequestSchema } from '@whipl/shared';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '../../components/ui/button';
import { ApiError, applyFieldErrors } from '../../lib/api-client';
import { FormAlert, FormField } from './auth-ui';
import { useResetPassword } from './use-auth';

const newPasswordFormSchema = resetPasswordRequestSchema.pick({ newPassword: true });

const linkClass =
  'inline-flex min-h-11 items-center font-medium text-accent underline-offset-4 hover:underline';

export function ResetPasswordForm({ token }: { token: string | undefined }) {
  const t = useTranslations('auth');
  const tErrors = useTranslations('apiErrors');
  const reset = useResetPassword();
  const form = useForm({
    resolver: zodResolver(newPasswordFormSchema),
    defaultValues: { newPassword: '' },
  });
  const { errors } = form.formState;
  const fields = {
    newPassword: form.register('newPassword'),
  };

  // Keep the token out of the address bar, history and Referer once the page has it.
  useEffect(() => {
    if (token !== undefined) window.history.replaceState(null, '', window.location.pathname);
  }, [token]);

  if (token === undefined || token === '') {
    return (
      <FormAlert>
        {t('reset.missingToken')}{' '}
        <Link href="/forgot-password" className={linkClass}>
          {t('reset.requestNew')}
        </Link>
      </FormAlert>
    );
  }

  if (reset.isSuccess) {
    return (
      <p role="status" className="text-ink">
        {t('reset.done')}{' '}
        <Link href="/login" className={linkClass}>
          {t('reset.loginLink')}
        </Link>
      </p>
    );
  }

  const onSubmit = form.handleSubmit(({ newPassword }) => {
    reset.mutate(
      { token, newPassword },
      {
        onError: (error) => {
          applyFieldErrors(error, form.setError);
        },
      },
    );
  });

  const error = reset.error instanceof ApiError ? reset.error : undefined;
  const tokenInvalid = error?.code === 'token_invalid';
  const failure =
    error !== undefined && error.fieldErrors.length === 0 && !tokenInvalid
      ? tErrors(error.code)
      : undefined;

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="grid gap-5">
      {tokenInvalid ? (
        <FormAlert>
          {t('reset.invalidToken')}{' '}
          <Link href="/forgot-password" className={linkClass}>
            {t('reset.requestNew')}
          </Link>
        </FormAlert>
      ) : null}
      {failure === undefined ? null : <FormAlert>{failure}</FormAlert>}
      <FormField
        id="reset-password"
        type="password"
        label={t('fields.newPassword')}
        hint={t('passwordHint', { min: PASSWORD_MIN_LENGTH })}
        autoComplete="new-password"
        error={errors.newPassword?.message}
        {...fields.newPassword}
      />
      <Button type="submit" disabled={reset.isPending} aria-busy={reset.isPending}>
        {reset.isPending ? t('pending') : t('reset.submit')}
      </Button>
    </form>
  );
}
