'use client';

import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

import { ChatConversation as Conversation } from '@/features/GroupChat/Conversation';
import { ChatPortal as Portal } from '@/features/GroupChat/Portal';
import { TelemetryNotification } from '@/features/GroupChat/TelemetryNotification';

const ChatPage = memo(() => {
  return (
    <>
      <Flexbox
        horizontal
        height={'100%'}
        style={{ overflow: 'hidden', position: 'relative' }}
        width={'100%'}
      >
        <Conversation />
        <Portal />
      </Flexbox>
      <TelemetryNotification mobile={false} />
    </>
  );
});

export default ChatPage;
