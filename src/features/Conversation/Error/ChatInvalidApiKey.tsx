import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ProviderIcon } from '@/components/LobeIcons';

import { BaseErrorForm } from './BaseErrorForm';

const ChatInvalidAPIKey = memo(({ provider }: { provider?: string }) => {
  const { t } = useTranslation('error');
  return (
    <BaseErrorForm
      avatar={<ProviderIcon provider={provider} shape="square" size={40} />}
      desc={t('unlock.apiKey.description')}
      title={t('unlock.apiKey.title')}
    />
  );
});

export { ChatInvalidAPIKey };
