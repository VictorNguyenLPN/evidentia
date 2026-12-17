import { Accordion, Flexbox, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';

import { SidebarBrand } from '@/features/HomeSidebar/Header/SidebarBrand';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import {
  sectionItemClassName,
  SectionTitle,
  useSectionTriggerStyle,
} from '@/features/NavPanel/components/SectionTitle';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';
import { SettingsSearchInput } from '@/features/SettingsSearch/SettingsSearchInput';
import { useImeAwareQuery } from '@/features/SettingsSearch/useImeAwareQuery';
import { normalizeSearchText } from '@/utils/normalizeSearchText';

import { adminSections } from './sections';

const adminSidebarGroups = [
  {
    key: 'system',
    sections: [adminSections.overview, adminSections.users, adminSections.database],
    titleKey: 'admin.navigationGroup.system',
  },
  {
    key: 'aiModels',
    sections: [adminSections.provider, adminSections.serviceModel],
    titleKey: 'admin.navigationGroup.aiModels',
  },
  {
    key: 'operations',
    sections: [adminSections.operations, adminSections.auditLog],
    titleKey: 'admin.navigationGroup.operations',
  },
] as const;

const AdminSidebarNavigation = () => {
  const { t } = useTranslation(['common', 'setting']);
  const { panelPaddingInline } = useNavItemMetrics();
  const sectionTriggerStyle = useSectionTriggerStyle();
  const [expandedGroups, setExpandedGroups] = useState<string[]>(() =>
    adminSidebarGroups.map(({ key }) => key),
  );
  const { inputProps, query } = useImeAwareQuery();
  const keyword = normalizeSearchText(query);
  const groups = adminSidebarGroups.map(({ key, sections, titleKey }) => ({
    key,
    sections: sections.map((section) => ({ ...section, title: t(section.titleKey) })),
    title: t(titleKey),
  }));
  const results = keyword
    ? groups.flatMap(({ sections, title }) =>
        normalizeSearchText(title).includes(keyword)
          ? sections
          : sections.filter((section) => normalizeSearchText(section.title).includes(keyword)),
      )
    : [];
  const renderLink = ({ icon, segment, title }: (typeof groups)[number]['sections'][number]) => (
    <NavLink end={segment !== adminSections.provider.segment} key={segment} to={`/${segment}`}>
      {({ isActive }) => <NavItem active={isActive} icon={icon} title={title} />}
    </NavLink>
  );

  return (
    <Flexbox aria-label={t('admin.title')} as="nav" gap={1} paddingInline={panelPaddingInline}>
      <SettingsSearchInput {...inputProps} />
      {keyword ? (
        results.length ? (
          <Flexbox gap={1} paddingBlock={4}>
            {results.map(renderLink)}
          </Flexbox>
        ) : (
          <Flexbox align="center" paddingBlock={24} paddingInline={8} role="status">
            <Text fontSize={12} type="secondary">
              {t('settingsSearch.empty', { keyword: query.trim(), ns: 'setting' })}
            </Text>
          </Flexbox>
        )
      ) : (
        <Accordion
          classNames={{ item: sectionItemClassName }}
          gap={1}
          indicatorPlacement="inline"
          styles={{ trigger: sectionTriggerStyle }}
          value={expandedGroups}
          items={groups.map(({ key, sections, title }) => ({
            children: <Flexbox gap={1}>{sections.map(renderLink)}</Flexbox>,
            key,
            title: <SectionTitle>{title}</SectionTitle>,
          }))}
          onValueChange={setExpandedGroups}
        />
      )}
    </Flexbox>
  );
};

export const AdminSidebar = ({ showSections }: { showSections: boolean }) => (
  <SideBarLayout
    body={showSections && <AdminSidebarNavigation />}
    contentStyle={{ height: 'auto' }}
    header={<SidebarBrand />}
  />
);
