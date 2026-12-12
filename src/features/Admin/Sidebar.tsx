import { Flexbox } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { BackToHomeNavItem } from '@/features/NavPanel/components/BackToHomeNavItem';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { NavPanelPortal } from '@/features/NavPanel/NavPanelPortal';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';

import { adminSections } from './sections';

const SidebarContent = ({ showSections }: { showSections: boolean }) => {
  const { t } = useTranslation('common');
  const { panelPaddingInline } = useNavItemMetrics();

  return (
    <SideBarLayout
      body={
        showSections && (
          <Flexbox
            aria-label={t('admin.title')}
            as="nav"
            gap={1}
            paddingInline={panelPaddingInline}
          >
            {Object.values(adminSections).map(({ icon, segment, titleKey }) => (
              <NavLink
                end={segment !== adminSections.provider.segment}
                key={titleKey}
                to={segment ? `/admin/${segment}` : '/admin'}
              >
                {({ isActive }) => <NavItem active={isActive} icon={icon} title={t(titleKey)} />}
              </NavLink>
            ))}
          </Flexbox>
        )
      }
      header={
        <SideBarHeaderLayout
          left={<BackToHomeNavItem hoverTextOnly paddingInline={0} />}
          paddingInline={4}
          showAccount={false}
        />
      }
    />
  );
};

export const AdminSidebar = ({ showSections }: { showSections: boolean }) => (
  <NavPanelPortal navKey="admin">
    <SidebarContent showSections={showSections} />
  </NavPanelPortal>
);
