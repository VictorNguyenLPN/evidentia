'use client';

import { AccordionRoot, Flexbox } from '@lobehub/ui';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { SideBarLayout } from '@/features/NavPanel/SideBarLayout';
import { useActiveLocation } from '@/hooks/useActiveLocation';
import { pageActions, usePageStore } from '@/store/page';

import { resolveDocsSection } from '../paths';
import { SidebarBody } from './Body';
import { PageSection } from './Body/PageSection';
import { FullListDrawer } from './Body/PageSection/FullListDrawer';
import { Header } from './Header';

/**
 * Every page of a section, not just the first rows it lists. The sections only
 * carry a capped slice, and the home dashboard's mixed list is capped too, so
 * without this panel an older page pushed out of the slice has no listing that
 * can reach it. One panel serves both sections; the last one opened wins.
 */
const FullListDrawerHost = memo(() => {
  const { t } = useTranslation('file');
  const [open, scope] = usePageStore((s) => [s.sectionFullListOpen, s.sectionFullListScope]);

  return (
    <FullListDrawer
      open={open}
      scope={scope}
      title={t(scope === 'mine' ? 'docs.myDocs.title' : 'docs.shared.title')}
      onClose={pageActions.closeSectionFullList}
    />
  );
});

FullListDrawerHost.displayName = 'DocsFullListDrawerHost';

export enum GroupKey {
  Library = 'library',
  MyDocs = 'my-docs',
  Shared = 'shared-docs',
}

const DEFAULT_OPEN = [GroupKey.Library, GroupKey.MyDocs, GroupKey.Shared];

/** The previous explorer still uses its folder and page shortcuts on legacy URLs. */
const ResourceSidebarContent = memo(() => {
  const workspaceId = useActiveWorkspaceId();
  const { panelPaddingInline } = useNavItemMetrics();
  const section = resolveDocsSection(useActiveLocation().pathname);

  if (section === 'overview' || section === 'laws' || section === 'private') {
    return <SideBarLayout header={<Header />} />;
  }

  return (
    <SideBarLayout
      contentStyle={{ height: 'auto' }}
      header={<Header legacy />}
      body={
        <>
          <Flexbox paddingInline={panelPaddingInline}>
            <AccordionRoot
              defaultValue={DEFAULT_OPEN}
              indicatorPlacement="inline"
              style={{ gap: 1 }}
            >
              <SidebarBody itemKey={GroupKey.Library} />
              <PageSection itemKey={GroupKey.MyDocs} scope={'mine'} />
              {workspaceId && <PageSection itemKey={GroupKey.Shared} scope={'shared'} />}
            </AccordionRoot>
          </Flexbox>
          <FullListDrawerHost />
        </>
      }
    />
  );
});

ResourceSidebarContent.displayName = 'ResourceSidebarContent';

export { ResourceSidebarContent };
