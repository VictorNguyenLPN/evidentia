'use client';

import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

import { LegalConversations } from '@/features/LegalChat/Conversations';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useActiveTabKey } from '@/hooks/useActiveTabKey';
import { useNavLayout } from '@/hooks/useNavLayout';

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
  const documents = topNavItems.find((item) => item.key === GroupKey.Resource)!;

  return (
    <Flexbox gap={1} paddingInline={panelPaddingInline}>
      <WorkspaceLink to={documents.url!}>
        <NavItem active={tab === documents.key} icon={documents.icon} title={documents.title} />
      </WorkspaceLink>
      <LegalConversations />
    </Flexbox>
  );
});

export { Body };
