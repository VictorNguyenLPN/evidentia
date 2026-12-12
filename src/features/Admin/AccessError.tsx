import { Button } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { AsyncError } from '@/components/AsyncError';

export const AdminAccessError = ({ status }: { status: 401 | 403 }) => {
  const { t } = useTranslation(['error', 'auth', 'common']);
  const { pathname, search } = useLocation();

  if (status === 403) {
    return (
      <AsyncError
        action={<Button href="/">{t('forbidden.backHome')}</Button>}
        description={t('admin.accessDenied', { ns: 'common' })}
        error={{ status }}
        title={t('forbidden.title')}
        variant="page"
      />
    );
  }

  const params = new URLSearchParams({ callbackUrl: pathname + search });
  return (
    <AsyncError
      error={{ status }}
      title={t('loginRequired.title')}
      variant="page"
      action={
        <Button href={`/signin?${params}`} type="primary">
          {t('betterAuth.signin.emailStep.title', { ns: 'auth' })}
        </Button>
      }
    />
  );
};
