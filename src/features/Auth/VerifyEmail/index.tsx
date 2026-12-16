'use client';

import { Button } from '@lobehub/ui';
import { ChevronLeftIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { z } from 'zod';

import { AuthCard } from '@/features/AuthCard';

import { VerifyEmailContent } from './VerifyEmailContent';

const VerifyEmailPage = () => {
  const { t } = useTranslation('auth');
  const [searchParams] = useSearchParams();
  const email = z.email().safeParse(searchParams.get('email')?.trim()).data;
  const callbackUrl = searchParams.get('callbackUrl') || '/';
  const signInUrl = searchParams.has('callbackUrl')
    ? `/signin?${new URLSearchParams({ callbackUrl })}`
    : '/signin';

  return (
    <AuthCard
      title={t('betterAuth.verifyEmail.title')}
      footer={
        <Button block href={signInUrl} icon={ChevronLeftIcon} size="large">
          {t('betterAuth.verifyEmail.backToSignIn')}
        </Button>
      }
      subtitle={
        email
          ? t('betterAuth.verifyEmail.description', { email })
          : t('betterAuth.verifyEmail.resend.missingEmail')
      }
    >
      {email && <VerifyEmailContent callbackUrl={callbackUrl} email={email} />}
    </AuthCard>
  );
};

export { VerifyEmailPage };
