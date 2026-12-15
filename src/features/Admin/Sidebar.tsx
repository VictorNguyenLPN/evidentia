import { Flexbox } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { SidebarBrand } from '@/features/HomeSidebar/Header/SidebarBrand';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';

import { adminSections } from './sections';

export const AdminSidebar = ({ showSections }: { showSections: boolean }) => {
  const { t } = useTranslation('common');
  const { panelPaddingInline } = useNavItemMetrics();

  return (
    <SideBarLayout
      contentStyle={{ height: 'auto' }}
      header={<SidebarBrand />}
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
                to={`/${segment}`}
              >
                {({ isActive }) => <NavItem active={isActive} icon={icon} title={t(titleKey)} />}
              </NavLink>
            ))}
          </Flexbox>
        )
      }
    />
  );
};
