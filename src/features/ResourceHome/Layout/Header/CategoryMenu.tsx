'use client';

import { Flexbox } from '@lobehub/ui';
import { LockIcon, ScaleIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';

import { PRIVATE_RESOURCE_PATH, SHARED_LEGAL_PATH } from '../../paths';

const items = [
  { icon: ScaleIcon, key: 'laws', label: 'sharedLegal', url: SHARED_LEGAL_PATH },
  {
    icon: LockIcon,
    key: 'private',
    label: 'privateLibrary',
    url: PRIVATE_RESOURCE_PATH,
  },
] as const;

const CategoryMenu = () => {
  const { t } = useTranslation('common');
  const { panelPaddingInline } = useNavItemMetrics();

  return (
    <Flexbox gap={1} paddingInline={panelPaddingInline}>
      {items.map((item) => (
        <WorkspaceLink key={item.key} to={item.url}>
          <NavItem icon={item.icon} title={t(`navigation.${item.label}`)} />
        </WorkspaceLink>
      ))}
    </Flexbox>
  );
};

export { CategoryMenu };
