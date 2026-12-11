'use client';

import { memo, useLayoutEffect } from 'react';

import { type ActionKeys } from '@/features/ChatInput';
import { FileUpload } from '@/features/ChatInput/ActionBar/Upload';
import { useChatInputResourceAccess } from '@/features/ChatInput/hooks/useChatInputResourceAccess';
import { ChatInput } from '@/features/Conversation';
import { contextSelectors, useConversationStore } from '@/features/Conversation/store';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useModelSupportImageOutput } from '@/hooks/useModelSupportImageOutput';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';
import { useChatStore } from '@/store/chat';

import { AgentConfigError } from './AgentConfigError';

const contextWindowRightActions: ActionKeys[] = ['model', 'voiceMessage', 'contextWindow'];
const mobileRightActions: ActionKeys[] = ['voiceMessage'];
const leftActions: ActionKeys[] = ['plus', 'voiceDictation'];
const promptTransformRightActions: ActionKeys[] = [
  'model',
  'promptTransform',
  'voiceMessage',
  'contextWindow',
];
const chatInputFeature = { agentActions: false };
const sendButtonProps = { shape: 'round' } as const;

const MobileAttachment = () => {
  const { canShowControls } = useChatInputResourceAccess();
  return canShowControls ? <FileUpload direct includeKnowledge={false} /> : null;
};

/**
 * MainChatInput
 *
 * Custom ChatInput implementation for main chat page.
 * Uses ChatInput from @/features/Conversation which handles all send logic
 * including error alerts display.
 * Only adds MessageFromUrl for desktop mode.
 */
const MainChatInput = memo(() => {
  const agentId = useConversationStore(contextSelectors.agentId);
  const mobile = useIsMobileWeb();
  const model = useAgentStore(agentByIdSelectors.getAgentModelById(agentId));
  const provider = useAgentStore(agentByIdSelectors.getAgentModelProviderById(agentId));
  const isAgentConfigLoading = useAgentStore(agentByIdSelectors.isAgentConfigLoadingById(agentId));
  const supportsImageOutput = useModelSupportImageOutput(model, provider);
  const desktopActions = supportsImageOutput
    ? promptTransformRightActions
    : contextWindowRightActions;

  // A model picked in a wide-screen draft is otherwise invisible after rotating the phone.
  useLayoutEffect(() => {
    if (!mobile) return;
    const { pendingNewTopicLlm, setPendingNewTopicLlm } = useChatStore.getState();
    if (pendingNewTopicLlm && pendingNewTopicLlm.agentId === agentId)
      setPendingNewTopicLlm(undefined);
  }, [agentId, mobile]);

  return (
    <>
      <AgentConfigError />
      <ChatInput
        skipScrollMarginWithList
        allowExpand={!mobile}
        feature={chatInputFeature}
        isConfigLoading={isAgentConfigLoading}
        leftActions={leftActions}
        leftContent={mobile ? <MobileAttachment /> : undefined}
        rightActions={mobile ? mobileRightActions : desktopActions}
        sendButtonProps={sendButtonProps}
        onEditorReady={(instance) => {
          // Sync to global ChatStore for compatibility with other features
          useChatStore.setState({ mainInputEditor: instance });
        }}
      />
    </>
  );
});

MainChatInput.displayName = 'MainChatInput';

export { MainChatInput };
