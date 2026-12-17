'use client';

import { Flexbox, Text } from '@lobehub/ui';
import { memo } from 'react';

import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';
import { ChatHydration } from '@/features/AgentChat/Conversation/ChatHydration';
import { Conversation as ConversationArea } from '@/features/AgentChat/Conversation/ConversationArea';
import { PortalPanel } from '@/features/AgentChat/Portal/features/PortalPanel';
import { useAgentContext } from '@/features/Conversation/useAgentContext';
import { NavHeader } from '@/features/NavHeader';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';

import { ProjectTopicActions } from './ProjectTopicActions';
import { useProjectConversation } from './useProjectConversation';

/**
 * Mobile has no working/terminal side panels: the project topic runs in the
 * same conversation stack as a mobile agent chat, under the page header.
 */
const MobileProjectConversation = memo(() => {
  const { fallback, restageDraft, stage, title, topic } = useProjectConversation();
  const { agentId } = useAgentContext();
  const isHeterogeneousAgent = useAgentStore(agentByIdSelectors.isAgentHeterogeneousById(agentId));

  if (fallback) return fallback;

  return (
    <Flexbox height={'100%'} style={{ minHeight: 0 }} width={'100%'}>
      <NavHeader
        right={topic && <ProjectTopicActions topic={topic} />}
        left={
          <Text ellipsis weight={600}>
            {title}
          </Text>
        }
      />
      {stage === 'ready' ? (
        <>
          <ChatHydration />
          <Flexbox
            flex={1}
            style={{ minHeight: 0, minWidth: 0, position: 'relative' }}
            onFocusCapture={restageDraft}
            onPointerDownCapture={restageDraft}
          >
            <ConversationArea compactHome={false} isHeterogeneousAgent={isHeterogeneousAgent} />
          </Flexbox>
        </>
      ) : (
        <ConversationSegmentSkeleton />
      )}
      <PortalPanel mobile />
    </Flexbox>
  );
});

MobileProjectConversation.displayName = 'MobileProjectConversation';

export { MobileProjectConversation };
