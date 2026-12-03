'use client';

import { memo } from 'react';

import { ChatHydration } from '@/features/AgentChat/Conversation/ChatHydration';
import { Conversation as ConversationArea } from '@/features/AgentChat/Conversation/ConversationArea';
import { PortalPanel } from '@/features/AgentChat/Portal/features/PortalPanel';
import { TelemetryNotification } from '@/features/AgentChat/TelemetryNotification';
import { Topic } from '@/features/MobileChat/Topic';

const MobileChatPage = memo(() => {
  return (
    <>
      <ChatHydration />
      <ConversationArea />
      <Topic />
      <PortalPanel mobile />
      <TelemetryNotification mobile />
    </>
  );
});

export default MobileChatPage;
