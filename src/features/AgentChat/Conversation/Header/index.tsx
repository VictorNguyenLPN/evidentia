'use client';

import { ActionIcon, Flexbox } from '@lobehub/ui';
import { SquarePen } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { AgentAvatar } from '@/components/AgentAvatar';
import { useAgentAvatarActivity } from '@/features/AgentAvatarActivity/useAgentAvatarActivity';
import { AgentMigrationBadge, useAgentTransferJob } from '@/features/AgentTransferMigration';
import { useAgentContext } from '@/features/Conversation/useAgentContext';
import { NavHeader } from '@/features/NavHeader';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { agentSelectors } from '@/store/agent/selectors';
import { useElectronStore } from '@/store/electron';

import { ChatActions } from './ChatActions';
import { TitleTags as Tags } from './Tags';

const Header = memo(({ pageLayout = false }: { pageLayout?: boolean }) => {
  const { agentId, topicId } = useAgentContext();
  const mobile = useIsMobileWeb();
  const { t } = useTranslation('topic');
  const navigate = useWorkspaceAwareNavigate();
  const { allowed, reason } = usePermission('create_content');
  const splitView = useElectronStore((s) => s.splitView);
  const agentMeta = useAgentStore((s) =>
    agentId ? agentSelectors.getAgentMetaById(agentId)(s) : undefined,
  );

  // Reuses the migration UI's SWR key without adding another poll.
  const { data: transferJob } = useAgentTransferJob({ agentId });

  const avatarActivity = useAgentAvatarActivity(splitView ? agentId : undefined);

  return (
    <NavHeader
      as={pageLayout ? 'header' : undefined}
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
      right={
        <>
          {transferJob && agentId && <AgentMigrationBadge agentId={agentId} />}
          {mobile && topicId && (
            <ActionIcon
              aria-label={t('actions.addNewTopic')}
              disabled={!allowed}
              icon={SquarePen}
              size={{ blockSize: 44, size: 20 }}
              title={allowed ? t('actions.addNewTopic') : reason}
              onClick={() => navigate('/')}
            />
          )}
          {pageLayout && topicId && (
            <ChatActions agentId={agentId} mobile={mobile} topicId={topicId} />
          )}
        </>
      }
    />
  );
});

export { Header };
