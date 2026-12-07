'use client';

import { Tooltip } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { EmptyNavItem } from '@/features/NavPanel/components/EmptyNavItem';
import { usePermission } from '@/hooks/usePermission';

import { createCreateNewProviderModal } from '../features/CreateNewProvider';

const AddNewProvider = () => {
  const { t } = useTranslation('modelProvider');
  const { allowed: canManageProvider, reason } = usePermission('manage_provider_key');

  const button = (
    <EmptyNavItem
      disabled={!canManageProvider}
      title={t('menu.addCustomProvider')}
      onClick={() => {
        if (!canManageProvider) return;
        createCreateNewProviderModal();
      }}
    />
  );

  return canManageProvider ? button : <Tooltip title={reason}>{button}</Tooltip>;
};

export { AddNewProvider };
