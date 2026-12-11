'use client';

import { useTranslation } from 'react-i18next';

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
      <ServiceModelForm scope={scope} />
    </>
  );
};

export { Page };
