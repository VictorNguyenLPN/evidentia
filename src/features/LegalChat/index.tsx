import { Flexbox } from '@lobehub/ui';
import { useSearchParams } from 'react-router';

import { ChatConversation } from '@/features/AgentChat/Conversation';
import { ChatHydration } from '@/features/AgentChat/Conversation/ChatHydration';
import { Header } from '@/features/AgentChat/Conversation/Header';
import { ConversationWorkspace } from '@/features/Conversation/Workspace';
import { useInitAgentConfig } from '@/hooks/useInitAgentConfig';
import { useAgentIdStoreSync } from '@/routes/(main)/agent/_layout/useAgentIdStoreSync';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';

import { ProjectConversationGuard } from './ProjectConversation';

export const LegalAgentSync = () => {
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const [searchParams] = useSearchParams();
  useInitAgentConfig(agentId);
  useAgentIdStoreSync({ activeId: agentId, topicFromQuery: searchParams.get('topic') });
  return null;
};

export const LegalChat = () => (
  <Flexbox flex={1} height="100%" style={{ minHeight: 0 }}>
    <ChatHydration />
    <ProjectConversationGuard>
      <ConversationWorkspace header={<Header />}>
        <ChatConversation />
      </ConversationWorkspace>
    </ProjectConversationGuard>
  </Flexbox>
);
