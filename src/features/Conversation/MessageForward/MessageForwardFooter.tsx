'use client';

import { Flexbox } from '@lobehub/ui';
import { memo, type ReactNode } from 'react';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { messageStateSelectors, useConversationStore } from '../store';
import { SelectionFooterBar } from './SelectionFooterBar';

interface MessageForwardFooterProps {
  children: ReactNode;
}

/**
 * Wraps the chat composer: while multi-selecting it hides the input and docks
 * the selection action bar at the bottom in its place. The input stays mounted
 * but display:none so the editor/draft state survives toggling selection mode.
 */
const MessageForwardFooter = memo<MessageForwardFooterProps>(({ children }) => {
  const isSelectionMode = useConversationStore(messageStateSelectors.isSelectionMode);
  const mobile = useIsMobileWeb();

  return (
    <>
      <Flexbox
        paddingBlock={mobile ? undefined : '0 16px'}
        style={isSelectionMode ? { display: 'none' } : undefined}
      >
        {children}
      </Flexbox>
      {isSelectionMode && <SelectionFooterBar />}
    </>
  );
});

MessageForwardFooter.displayName = 'MessageForwardFooter';

export { MessageForwardFooter };
