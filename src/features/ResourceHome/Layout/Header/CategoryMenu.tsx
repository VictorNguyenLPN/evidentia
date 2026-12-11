'use client';

import { Flexbox } from '@lobehub/ui';
import { LayoutDashboardIcon, LockIcon, ScaleIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useActiveLocation } from '@/hooks/useActiveLocation';

import {
  PRIVATE_RESOURCE_PATH,
  resolveDocsSection,
  RESOURCE_HOME_PATH,
  SHARED_LEGAL_PATH,
} from '../../paths';

const items = [
  {
    escape: true,
    icon: LayoutDashboardIcon,
    key: 'overview',
    label: 'resourceOverview',
    url: RESOURCE_HOME_PATH,
  },
  { icon: ScaleIcon, key: 'laws', label: 'sharedLegal', url: SHARED_LEGAL_PATH },
  {
    escape: true,
    icon: LockIcon,
    key: 'private',
    label: 'privateLibrary',
    url: PRIVATE_RESOURCE_PATH,
  },
] as const;

const CategoryMenu = () => {
  const { t } = useTranslation('common');
  const { pathname } = useActiveLocation();
  const { panelPaddingInline } = useNavItemMetrics();
  const activeSection = resolveDocsSection(pathname);

  return (
    <Flexbox gap={1} paddingInline={panelPaddingInline}>
      {items.map((item) => {
        const active = activeSection === item.key;
        return (
          <WorkspaceLink
            aria-current={active ? 'page' : undefined}
            escape={'escape' in item}
            key={item.key}
            to={item.url}
          >
            <NavItem active={active} icon={item.icon} title={t(`navigation.${item.label}`)} />
          </WorkspaceLink>
        );
      })}
    </Flexbox>
  );
};

export { CategoryMenu };
