'use client';

import { useTranslation } from 'react-i18next';

import { SourceSettings } from '@/features/PersonalChatApi/SourceSettings';
import { ServiceModelForm } from '@/features/ServiceModel';
import { SettingHeader } from '@/features/Settings/features/SettingHeader';

interface PageProps {
  scope?: 'personal' | 'workspace';
  showSettingHeader?: boolean;
}

const Page = ({ scope, showSettingHeader = true }: PageProps) => {
  const { t } = useTranslation('setting');
  return (
    <>
      {showSettingHeader && <SettingHeader title={t('tab.serviceModel')} />}
      {scope === 'workspace' ? (
        <ServiceModelForm scope={scope} />
      ) : (
        <SourceSettings>
          <SettingHeader title={t('personalChatApi.systemModels')} />
          <ServiceModelForm scope={scope} />
        </SourceSettings>
      )}
    </>
  );
};

export { Page };
