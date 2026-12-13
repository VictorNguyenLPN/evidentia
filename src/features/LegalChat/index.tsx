import { Flexbox } from '@lobehub/ui';

import { ChatConversation } from '@/features/AgentChat/Conversation';
import { ChatHydration } from '@/features/AgentChat/Conversation/ChatHydration';
import { Header } from '@/features/AgentChat/Conversation/Header';
import { ConversationWorkspace } from '@/features/Conversation/Workspace';

import { ProjectConversationGuard } from './ProjectConversation';

export const LegalChat = () => (
  <Flexbox flex={1} height="100%" style={{ minHeight: 0 }}>
    <ChatHydration />
    <ProjectConversationGuard>
      <ConversationWorkspace header={<Header pageLayout />}>
        <ChatConversation home />
      </ConversationWorkspace>
    </ProjectConversationGuard>
  </Flexbox>
);
