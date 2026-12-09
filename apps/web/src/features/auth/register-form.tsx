'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PASSWORD_MIN_LENGTH, registerRequestSchema } from '@whipl/shared';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';

import { Button } from '../../components/ui/button';
import { ApiError, applyFieldErrors } from '../../lib/api-client';
import { FormAlert, FormField } from './auth-ui';
import { safeNextPath } from './next-path';
import { useRegister } from './use-auth';

export function RegisterForm({ next }: { next: string | undefined }) {
  const t = useTranslations('auth');
  const tErrors = useTranslations('apiErrors');
  const router = useRouter();
  const register = useRegister();
  const form = useForm({
    resolver: zodResolver(registerRequestSchema),
    defaultValues: { displayName: '', email: '', password: '' },
  });
  const { errors } = form.formState;
  const fields = {
    displayName: form.register('displayName'),
    email: form.register('email'),
    password: form.register('password'),
  };

  const onSubmit = form.handleSubmit((body) => {
    register.mutate(body, {
      onSuccess: () => {
        router.replace(safeNextPath(next));
        router.refresh();
      },
      onError: (error) => {
        applyFieldErrors(error, form.setError);
      },
    });
  });

  let failure: string | undefined;
  if (register.error instanceof ApiError && register.error.fieldErrors.length === 0) {
    // 409: neutral wording that does not confirm the email exists (API_SPECIFICATION.md §4.2).
    failure =
      register.error.code === 'conflict' ? t('register.conflict') : tErrors(register.error.code);
  }

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="grid gap-5">
      {failure === undefined ? null : <FormAlert>{failure}</FormAlert>}
      <FormField
        id="register-name"
        label={t('fields.displayName')}
        autoComplete="nickname"
        error={errors.displayName?.message}
        {...fields.displayName}
      />
      <FormField
        id="register-email"
        type="email"
        label={t('fields.email')}
        autoComplete="email"
        inputMode="email"
        error={errors.email?.message}
        {...fields.email}
      />
      <FormField
        id="register-password"
        type="password"
        label={t('fields.password')}
        hint={t('passwordHint', { min: PASSWORD_MIN_LENGTH })}
        autoComplete="new-password"
        error={errors.password?.message}
        {...fields.password}
      />
      <Button type="submit" disabled={register.isPending} aria-busy={register.isPending}>
        {register.isPending ? t('pending') : t('register.submit')}
      </Button>
    </form>
  );
}
