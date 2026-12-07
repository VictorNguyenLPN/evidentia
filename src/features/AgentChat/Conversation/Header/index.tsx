'use client';

import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

import { AgentAvatar } from '@/components/AgentAvatar';
import { useAgentAvatarActivity } from '@/features/AgentAvatarActivity/useAgentAvatarActivity';
import { AgentMigrationBadge, useAgentTransferJob } from '@/features/AgentTransferMigration';
import { useAgentContext } from '@/features/Conversation/useAgentContext';
import { NavHeader } from '@/features/NavHeader';
import { useAgentStore } from '@/store/agent';
import { agentSelectors } from '@/store/agent/selectors';
import { useElectronStore } from '@/store/electron';

import { TitleTags as Tags } from './Tags';

const Header = memo(() => {
  const { agentId } = useAgentContext();
  const splitView = useElectronStore((s) => s.splitView);
  const agentMeta = useAgentStore((s) =>
    agentId ? agentSelectors.getAgentMetaById(agentId)(s) : undefined,
  );

  // Reuses the migration UI's SWR key without adding another poll.
  const { data: transferJob } = useAgentTransferJob({ agentId });

  const avatarActivity = useAgentAvatarActivity(splitView ? agentId : undefined);

  return (
    <NavHeader
      right={transferJob && agentId ? <AgentMigrationBadge agentId={agentId} /> : undefined}
      left={
        <Flexbox allowShrink horizontal align={'center'} gap={4} style={{ minWidth: 0 }}>
          {splitView && agentMeta && (
            <AgentAvatar
              {...avatarActivity.avatar}
              {...avatarActivity.hover}
              agentId={agentId}
              alt={agentMeta.title}
              avatar={agentMeta.avatar}
              background={agentMeta.backgroundColor}
              name={agentMeta.title}
              shape={'square'}
              size={24}
              style={{ flex: 'none', marginInlineStart: 8 }}
              title={agentMeta.title}
            />
          )}
          <Tags />
        </Flexbox>
      }
    />
  );
});

export { Header };
