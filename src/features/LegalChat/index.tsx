import { Flexbox } from '@lobehub/ui';

import { ChatConversation } from '@/features/AgentChat/Conversation';
import { ChatHydration } from '@/features/AgentChat/Conversation/ChatHydration';
import { Header } from '@/features/AgentChat/Conversation/Header';
import { ConversationWorkspace } from '@/features/Conversation/Workspace';

import { ChatNavigation } from './ChatNavigation';
import { ProjectConversationGuard } from './ProjectConversation';

export const LegalChat = () => (
  <Flexbox flex={1} height="100%" style={{ minHeight: 0 }}>
    <ChatHydration />
    <ProjectConversationGuard>
      {(hasSavedTopic) => (
        <ConversationWorkspace header={hasSavedTopic ? <Header pageLayout /> : <ChatNavigation />}>
          <ChatConversation home />
        </ConversationWorkspace>
      )}
    </ProjectConversationGuard>
  </Flexbox>
);
