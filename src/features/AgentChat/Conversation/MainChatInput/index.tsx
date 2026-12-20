'use client';

import { type ChatInputProps as EditorChatInputProps } from '@lobehub/editor/react';
import { createModal, Flexbox, useModalContext } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { ModalBody } from '@/components/ModalLayout';
import { type ActionKeys } from '@/features/ChatInput';
import { Plus } from '@/features/ChatInput/ActionBar/Plus';
import { FileUpload } from '@/features/ChatInput/ActionBar/Upload';
import { useChatInputResourceAccess } from '@/features/ChatInput/hooks/useChatInputResourceAccess';
import { ChatInput } from '@/features/Conversation';
import { contextSelectors, useConversationStore } from '@/features/Conversation/store';
import { legalChatPath } from '@/features/LegalChat/navigation';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useModelSupportImageOutput } from '@/hooks/useModelSupportImageOutput';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';
import { useChatStore } from '@/store/chat';

import { AgentConfigError } from './AgentConfigError';
import { DraftProjectPicker } from './DraftProjectPicker';

const contextWindowRightActions: ActionKeys[] = ['model', 'voiceMessage', 'contextWindow'];
const mobileRightActions: ActionKeys[] = ['voiceMessage'];
const leftActions: ActionKeys[] = ['plus', 'voiceDictation'];
const promptTransformRightActions: ActionKeys[] = [
  'model',
  'promptTransform',
  'voiceMessage',
  'contextWindow',
];
const chatRightActions: ActionKeys[] = ['model', 'voiceMessage'];
const chatInputFeature = { agentActions: false };
const sendButtonProps = { shape: 'round' } as const;

const styles = stylex.create({
  placeholder: {
    display: 'block',
    maxWidth: '100cqi',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

// Keep the editor wrapper stable when the composer moves to the bottom.
const simpleInput: EditorChatInputProps = {
  minHeight: 56,
  resize: false,
  // A pill at one line, with usable corners when the draft grows taller.
  style: { borderRadius: 32 },
};

const stackedInput: EditorChatInputProps = {
  ...simpleInput,
  style: { borderRadius: cssVar.borderRadiusLG },
  styles: { body: { containerType: 'inline-size' } },
};

const ChooseProject = () => {
  const navigate = useWorkspaceAwareNavigate();
  const { close } = useModalContext();
  return (
    <ModalBody>
      <DraftProjectPicker
        value={null}
        onChange={(projectId) => {
          if (!projectId) return;
          close();
          navigate(legalChatPath({ projectId }));
        }}
      />
    </ModalBody>
  );
};

const CompactActions = () => {
  const { t } = useTranslation('home');
  const { canShowControls } = useChatInputResourceAccess();
  return canShowControls ? (
    <Plus
      onChooseProject={() =>
        createModal({
          content: <ChooseProject />,
          footer: null,
          title: t('legal.mode.chooseProject'),
          width: 360,
        })
      }
    />
  ) : null;
};

const ComposerActions = () => {
  const { canShowControls } = useChatInputResourceAccess();
  return canShowControls ? (
    <Flexbox horizontal align="center" gap={4}>
      <FileUpload direct includeKnowledge={false} />
    </Flexbox>
  ) : null;
};

/**
 * MainChatInput
 *
 * Custom ChatInput implementation for main chat page.
 * Uses ChatInput from @/features/Conversation which handles all send logic
 * including error alerts display.
 * Only adds MessageFromUrl for desktop mode.
 */
const MainChatInput = memo(
  ({
    compactHome,
    showAttachment,
    temporary,
  }: {
    compactHome?: boolean;
    showAttachment?: boolean;
    temporary?: boolean;
  }) => {
    const { t } = useTranslation('home');
    const agentId = useConversationStore(contextSelectors.agentId);
    const mobile = useIsMobileWeb();
    const model = useAgentStore(agentByIdSelectors.getAgentModelById(agentId));
    const provider = useAgentStore(agentByIdSelectors.getAgentModelProviderById(agentId));
    const isAgentConfigLoading = useAgentStore(
      agentByIdSelectors.isAgentConfigLoadingById(agentId),
    );
    const supportsImageOutput = useModelSupportImageOutput(model, provider);
    const desktopActions = compactHome
      ? chatRightActions
      : supportsImageOutput
        ? promptTransformRightActions
        : contextWindowRightActions;
    const leftContent =
      !compactHome && (mobile || showAttachment) ? <ComposerActions /> : undefined;

    return (
      <>
        <AgentConfigError />
        <ChatInput
          autoFocus
          skipScrollMarginWithList
          allowExpand={!mobile && !compactHome}
          disableQueue={temporary}
          editorRows={compactHome ? 1 : undefined}
          feature={chatInputFeature}
          inputContainerProps={compactHome ? (mobile ? stackedInput : simpleInput) : undefined}
          isConfigLoading={isAgentConfigLoading}
          leadingContent={compactHome ? <CompactActions /> : undefined}
          leftActions={leftActions}
          leftContent={leftContent}
          rightActions={mobile && !compactHome ? mobileRightActions : desktopActions}
          sendButtonProps={sendButtonProps}
          placeholder={
            compactHome ? (
              <span {...stylex.props(styles.placeholder)}>{t('legal.mode.chatPlaceholder')}</span>
            ) : undefined
          }
          onEditorReady={(instance) => {
            // Sync to global ChatStore for compatibility with other features
            useChatStore.setState({ mainInputEditor: instance });
          }}
        />
      </>
    );
  },
);

MainChatInput.displayName = 'MainChatInput';

export { MainChatInput };
