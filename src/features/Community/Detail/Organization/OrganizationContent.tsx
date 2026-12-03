'use client';

import { Flexbox } from '@lobehub/ui';
import { memo, useMemo } from 'react';

import {
  type WorkspaceDetailContextConfig,
  WorkspaceDetailProvider,
} from '@/features/Community/Detail/Workspace/DetailProvider';
import { WorkspaceAgentList } from '@/features/Community/Detail/Workspace/WorkspaceAgentList';
import { WorkspaceGroupList } from '@/features/Community/Detail/Workspace/WorkspaceGroupList';
import { WorkspacePluginList } from '@/features/Community/Detail/Workspace/WorkspacePluginList';
import { WorkspaceSkillList } from '@/features/Community/Detail/Workspace/WorkspaceSkillList';

import { useOrganizationDetailContext } from './DetailProvider';

const OrganizationContent = memo(() => {
  const {
    agents,
    agentCount,
    agentGroups,
    groupCount,
    mobile,
    plugins,
    skills,
    totalInstalls,
    user,
  } = useOrganizationDetailContext();

  const workspaceConfig = useMemo<WorkspaceDetailContextConfig>(
    () => ({
      agentCount,
      agentGroups,
      agents,
      canEdit: false,
      groupCount,
      mobile,
      plugins,
      skills,
      totalInstalls,
      user,
    }),
    [agentCount, agentGroups, agents, groupCount, mobile, plugins, skills, totalInstalls, user],
  );

  return (
    <WorkspaceDetailProvider config={workspaceConfig}>
      <Flexbox gap={32}>
        <WorkspaceAgentList />
        <WorkspaceGroupList />
        <WorkspaceSkillList />
        <WorkspacePluginList />
      </Flexbox>
    </WorkspaceDetailProvider>
  );
});

export { OrganizationContent };
