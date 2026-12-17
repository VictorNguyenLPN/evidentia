'use client';

import { Flexbox } from '@lobehub/ui';
import { Fragment, memo } from 'react';

import { LegalConversations } from '@/features/LegalChat/Conversations';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useActiveTabKey } from '@/hooks/useActiveTabKey';
import { useNavLayout } from '@/hooks/useNavLayout';

import { SidebarSearchButton } from '../Search';

export enum GroupKey {
  Agent = 'agent',
  Channels = 'channels',
  Community = 'community',
  Favorites = 'favorites',
  Pages = 'pages',
  Project = 'project',
  Recents = 'recents',
  Resource = 'resource',
}

const Body = memo(() => {
  const { panelPaddingInline } = useNavItemMetrics();
  const tab = useActiveTabKey();
  const { topNavItems } = useNavLayout();
  const links = topNavItems.filter((item) => item.url && item.key !== 'home');

  return (
    <Flexbox gap={1} paddingInline={panelPaddingInline}>
      {links.map((item) => (
        <Fragment key={item.key}>
          <WorkspaceLink
            aria-current={tab === item.key ? 'page' : undefined}
            reloadDocument={item.key === 'admin'}
            to={item.url!}
          >
            <NavItem active={tab === item.key} icon={item.icon} title={item.title} />
          </WorkspaceLink>
          {item.key === 'spaces' && <SidebarSearchButton />}
        </Fragment>
      ))}
      <LegalConversations />
    </Flexbox>
  );
});

export { Body };
