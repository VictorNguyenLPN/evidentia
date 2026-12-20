'use client';

import * as stylex from '@stylexjs/stylex';
import { ChevronLeftIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';

import { Body } from './Body';
import { SETTINGS_SIDEBAR_PADDING_INLINE, styles } from './style';

const SidebarContent = () => {
  const { t } = useTranslation('common');

  return (
    <SideBarLayout
      body={<Body />}
      header={
        <SideBarHeaderLayout
          paddingInline={SETTINGS_SIDEBAR_PADDING_INLINE}
          showAccount={false}
          left={
            <WorkspaceLink escape to="/" {...stylex.props(styles.homeLink)}>
              <NavItem
                clickable={false}
                icon={ChevronLeftIcon}
                iconColor="currentColor"
                title={t('navigation.backToHome')}
                titleColor="currentColor"
              />
            </WorkspaceLink>
          }
        />
      }
    />
  );
};

export { SidebarContent };
