'use client';

import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useActiveLocation } from '@/hooks/useActiveLocation';
import { useActiveTabKey } from '@/hooks/useActiveTabKey';
import { useNavLayout } from '@/hooks/useNavLayout';

const Nav = memo(() => {
  const tab = useActiveTabKey();
  const { search } = useActiveLocation();
  const { topNavItems } = useNavLayout();
  const { panelPaddingInline } = useNavItemMetrics();
  const item = topNavItems.find(({ hidden, key }) => !hidden && key === 'home');

  if (!item?.url) return null;

  const query = new URLSearchParams(search);
  const active = tab === item.key && !query.get('chat') && !query.get('project');

  return (
    <Flexbox paddingInline={panelPaddingInline}>
      <WorkspaceLink aria-current={active ? 'page' : undefined} to={item.url}>
        <NavItem active={active} icon={item.icon} title={item.title} />
      </WorkspaceLink>
    </Flexbox>
  );
});

export { Nav };
