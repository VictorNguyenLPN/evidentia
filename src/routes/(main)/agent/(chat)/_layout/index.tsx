'use client';

import { Outlet } from 'react-router';

import { RenderProfiler } from '@/components/RenderProfiler';
import { Header as ChatHeader } from '@/features/AgentChat/Conversation/Header';
import { ConversationWorkspace } from '@/features/Conversation/Workspace';

const ChatLayout = () => (
  <RenderProfiler region={'conversation'}>
    <ConversationWorkspace header={<ChatHeader />}>
      <Outlet />
    </ConversationWorkspace>
  </RenderProfiler>
);

export default ChatLayout;
