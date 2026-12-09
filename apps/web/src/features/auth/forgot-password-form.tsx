'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordRequestSchema } from '@whipl/shared';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';

import { Button } from '../../components/ui/button';
import { ApiError, applyFieldErrors } from '../../lib/api-client';
import { FormAlert, FormField } from './auth-ui';
import { useForgotPassword } from './use-auth';

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const tErrors = useTranslations('apiErrors');
  const forgot = useForgotPassword();
  const form = useForm({
    resolver: zodResolver(forgotPasswordRequestSchema),
    defaultValues: { email: '' },
  });
  const { errors } = form.formState;
  const fields = {
    email: form.register('email'),
  };

  // Same answer for every email, registered or not (US-10 AC1).
  if (forgot.isSuccess) {
    return (
      <p role="status" className="text-ink">
        {t('forgot.sent')}
      </p>
    );
  }

  const onSubmit = form.handleSubmit((body) => {
    forgot.mutate(body, {
      onError: (error) => {
        applyFieldErrors(error, form.setError);
      },
    });
  });
  const failure =
    forgot.error instanceof ApiError && forgot.error.fieldErrors.length === 0
      ? tErrors(forgot.error.code)
      : undefined;

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="grid gap-5">
      {failure === undefined ? null : <FormAlert>{failure}</FormAlert>}
      <FormField
        id="forgot-email"
        type="email"
        label={t('fields.email')}
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...fields.email}
      />
      <Button type="submit" disabled={forgot.isPending} aria-busy={forgot.isPending}>
        {forgot.isPending ? t('pending') : t('forgot.submit')}
      </Button>
    </form>
  );
}
