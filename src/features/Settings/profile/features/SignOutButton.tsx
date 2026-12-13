'use client';

import { Button, Flexbox } from '@lobehub/ui';
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { useUserStore } from '@/store/user';

export const SignOutButton = () => {
  const { t } = useTranslation('auth');
  const signOut = useUserStore((s) => s.logout);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();

  const handleSignOut = async () => {
    if (pending) return;
    setPending(true);
    setError(undefined);
    try {
      await signOut();
    } catch (error) {
      setError(error);
    } finally {
      setPending(false);
    }
  };

  return (
    <Flexbox align="flex-start" gap={8}>
      <Button
        danger
        disabled={pending}
        icon={LogOut}
        loading={pending}
        variant="ghost"
        onClick={handleSignOut}
      >
        {t('signout')}
      </Button>
      {!!error && (
        <div role="alert">
          <AsyncError align="start" error={error} variant="inline" />
        </div>
      )}
    </Flexbox>
  );
};
