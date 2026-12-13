'use client';

import { type ChatInputProps as EditorChatInputProps } from '@lobehub/editor/react';
import { Flexbox } from '@lobehub/ui';
import { memo, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type ActionKeys } from '@/features/ChatInput';
import { Plus } from '@/features/ChatInput/ActionBar/Plus';
import { Tools } from '@/features/ChatInput/ActionBar/Tools';
import { FileUpload } from '@/features/ChatInput/ActionBar/Upload';
import { useChatInputResourceAccess } from '@/features/ChatInput/hooks/useChatInputResourceAccess';
import { ChatInput } from '@/features/Conversation';
import { contextSelectors, useConversationStore } from '@/features/Conversation/store';
import { useProjectDraftStaging } from '@/features/Projects/Conversation/useProjectDraftStaging';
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
const noDirectories: ReadonlySet<string> = new Set();

// Keep the editor in the same DOM branch in both landing modes. The editor
// container adds a wrapper (and remounts the editor) when resize is enabled.
const simpleInput: EditorChatInputProps = {
  minHeight: 56,
  resize: false,
  // A pill at one line, with usable corners when the draft grows taller.
  style: { borderRadius: 32 },
};
const workInput: EditorChatInputProps = { minHeight: 68, resize: false };

const CompactActions = ({ onOpenWork }: { onOpenWork?: () => void }) => {
  const { canShowControls } = useChatInputResourceAccess();
  return canShowControls ? <Plus onChooseProject={onOpenWork} /> : null;
};

const ComposerActions = ({
  onProjectChange,
  projectId,
  work,
}: {
  onProjectChange: (id: string | null) => void;
  projectId: string | null;
  work: boolean;
}) => {
  const { canShowControls } = useChatInputResourceAccess();
  if (!canShowControls) return null;

  return (
    <Flexbox horizontal align="center" gap={4} style={{ minWidth: 0 }}>
      <FileUpload direct includeKnowledge={false} />
      {work && (
        <>
          <Tools />
          <DraftProjectPicker value={projectId} onChange={onProjectChange} />
        </>
      )}
    </Flexbox>
  );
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
    landingMode,
    onOpenWork,
    showAttachment,
  }: {
    landingMode?: 'chat' | 'work';
    onOpenWork?: () => void;
    showAttachment?: boolean;
  }) => {
    const { t } = useTranslation('home');
    const agentId = useConversationStore(contextSelectors.agentId);
    const mobile = useIsMobileWeb();
    const [projectId, setProjectId] = useState<string | null>(null);
    const chat = landingMode === 'chat';
    const work = landingMode === 'work';
    const project = work ? (projectId ?? undefined) : undefined;
    const restageProject = useProjectDraftStaging(
      agentId && project ? { agentId, projectId: project } : undefined,
      noDirectories,
      project,
    );
    const model = useAgentStore(agentByIdSelectors.getAgentModelById(agentId));
    const provider = useAgentStore(agentByIdSelectors.getAgentModelProviderById(agentId));
    const isAgentConfigLoading = useAgentStore(
      agentByIdSelectors.isAgentConfigLoadingById(agentId),
    );
    const supportsImageOutput = useModelSupportImageOutput(model, provider);
    const desktopActions = chat
      ? chatRightActions
      : supportsImageOutput
        ? promptTransformRightActions
        : contextWindowRightActions;
    const leftContent =
      !chat && (mobile || showAttachment) ? (
        <ComposerActions projectId={projectId} work={work} onProjectChange={setProjectId} />
      ) : undefined;
    const placeholder = landingMode
      ? t(work ? 'legal.mode.workPlaceholder' : 'legal.mode.chatPlaceholder')
      : undefined;

    // A model picked in a wide-screen draft is otherwise invisible after rotating the phone.
    useLayoutEffect(() => {
      if (!mobile) return;
      const { pendingNewTopicLlm, setPendingNewTopicLlm } = useChatStore.getState();
      if (pendingNewTopicLlm && pendingNewTopicLlm.agentId === agentId)
        setPendingNewTopicLlm(undefined);
    }, [agentId, mobile]);

    return (
      <div onFocusCapture={restageProject} onPointerDownCapture={restageProject}>
        <AgentConfigError />
        <ChatInput
          skipScrollMarginWithList
          allowExpand={!mobile && !chat}
          editorRows={chat ? 1 : undefined}
          feature={chatInputFeature}
          inputContainerProps={landingMode ? (work ? workInput : simpleInput) : undefined}
          isConfigLoading={isAgentConfigLoading}
          leadingContent={chat ? <CompactActions onOpenWork={onOpenWork} /> : undefined}
          leftActions={leftActions}
          leftContent={leftContent}
          placeholder={placeholder}
          rightActions={mobile ? mobileRightActions : desktopActions}
          sendButtonProps={sendButtonProps}
          showControlBar={!work}
          onEditorReady={(instance) => {
            // Sync to global ChatStore for compatibility with other features
            useChatStore.setState({ mainInputEditor: instance });
          }}
        />
      </div>
    );
  },
);

MainChatInput.displayName = 'MainChatInput';

export { MainChatInput };
