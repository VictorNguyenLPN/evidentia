import type {
  ChatTopicMetadata,
  ConversationContext,
  CreateThreadWithMessageParams,
  MessageMetadata,
  resolveAgentAgencyConfig,
  SendMessageParams,
  SendMessageServerResponse,
  UIChatMessage,
  WorkingDirConfig,
} from '@lobechat/types';
import type { ModelProvider } from 'model-bank';

import type { ChatInputEditor } from '@/features/ChatInput';
import type { ChatStore } from '@/store/chat';
import type { AgentRuntimeType } from '@/store/chat/slices/agentRun/actions/dispatch/agentDispatcher';
import type {
  parseMentionedAgentsFromEditorData,
  SingleAgentMentionDirectRoute,
} from '@/store/chat/slices/agentRun/actions/entries/commandBus';
import type { ParsedLocalFileReference } from '@/store/chat/slices/agentRun/actions/entries/commandBus/parseCommands';
import type { buildRunLifecycle } from '@/store/chat/slices/agentRun/actions/lifecycle/buildRunLifecycle';
import type { RunScope } from '@/store/chat/slices/agentRun/actions/lifecycle/types';
import type { PendingNewTopicDirectory } from '@/store/chat/slices/topic/initialState';

import type { SourceTopicDirectory } from './runCwd';

/**
 * Extended params for sendMessage with context
 */
export interface SendMessageWithContextParams extends SendMessageParams {
  /**
   * Conversation context (required for cross-store usage)
   * Contains sessionId, topicId, and threadId
   */
  context: ConversationContext;
  /**
   * Editor owned by the calling ConversationProvider. Embedded conversations
   * must not fall back to ChatStore's global editor, which may belong to a
   * sibling panel. Pass `null` when the send is not backed by a composer editor
   * at all, so a failed send is not written into the global one.
   */
  inputEditor?: ChatInputEditor | null;
  /** Restore composer-owned context when sending fails before a message owns it. */
  onPreflightFailure?: () => void;
  /**
   * Called as soon as the backend reports a newly created topic id, so callers
   * with an isolated topic scope (e.g. Task Manager) can switch their UI to the
   * new topic while the AI response is still streaming.
   *
   * Only invoked when `context.isolatedTopic` is true; otherwise the store's
   * own `switchTopic` handles the transition on the global chat store.
   */
  onTopicCreated?: (topicId: string) => void | Promise<void>;
  /** Topic a new topic continues (a handoff): only its cwd carries over, never its CLI session. */
  sourceTopic?: SourceTopicDirectory;
}

/**
 * Result returned from sendMessage
 */
export interface SendMessageResult {
  /** The created assistant message ID */
  assistantMessageId: string;
  /** The created thread ID (if a new thread was created) */
  createdThreadId?: string;
  /** The created topic ID (if a new topic was created in this call) */
  createdTopicId?: string;
  /** The created user message ID */
  userMessageId: string;
}

export type SendMessageServerResponseMeta = SendMessageServerResponse & {
  __isPartialMessages?: boolean;
};

export interface OptimisticTopicPlaceholder {
  id: string;
  metadata?: ChatTopicMetadata;
  /** Pinned model snapshot — top-level `topics.model` column, not metadata. */
  model?: string;
  provider?: string;
  title: string;
}

export interface SendNotificationController {
  detachUnacceptedCallerAbort: () => void;
  hasNotifiedAccepted: () => boolean;
  notifyMessageAccepted: () => void;
  notifyMessagePersisted: () => void;
  setDetachCallerAbort: (detach: () => void) => void;
  setSendOperationId: (operationId: string) => void;
}

export interface SendPreflightData {
  agencyConfig: ReturnType<typeof resolveAgentAgencyConfig> | undefined;
  agentConfig: any;
  agentId: string;
  agentState: any;
  context: ConversationContext;
  contextSelections: SendMessageWithContextParams['contextSelections'];
  currentContextKey: string;
  directMentionRoute: SingleAgentMentionDirectRoute | undefined;
  editorData: SendMessageWithContextParams['editorData'];
  enrichedSelectedSkills: any[];
  enrichedSelectedTools: any[];
  executeClientAgent: ChatStore['executeClientAgent'];
  fileIdList: string[] | undefined;
  files: SendMessageWithContextParams['files'];
  firstSendWorktree: SendMessageWithContextParams['firstSendWorktree'];
  forceNewTopicFromExisting: boolean;
  forceRuntime: SendMessageWithContextParams['forceRuntime'];
  hasMentionedAgents: boolean;
  heterogeneousProvider: ReturnType<() => any>;
  inheritedTopic: any;
  inputEditorData: SendMessageWithContextParams['editorData'];
  inputMessages: SendMessageWithContextParams['messages'];
  inputParentId: SendMessageWithContextParams['parentId'];
  isGatewayMode: boolean;
  localFileReferences: ParsedLocalFileReference[];
  mentionedAgents: ReturnType<typeof parseMentionedAgentsFromEditorData>;
  message: string;
  mintedTopicId: string | undefined;
  newThread: CreateThreadWithMessageParams | undefined;
  newTopicProject: { projectId?: string; projectWorkingDirectoryId?: string } | undefined;
  newTopicTitle: string;
  newTopicWorkingDirectory: SendMessageWithContextParams['newTopicWorkingDirectory'];
  onlyAddUserMessage: SendMessageWithContextParams['onlyAddUserMessage'];
  onPreflightFailure: SendMessageWithContextParams['onPreflightFailure'];
  onTopicCreated: SendMessageWithContextParams['onTopicCreated'];
  operationContext: ConversationContext;
  optimisticUserMessageId: SendMessageWithContextParams['optimisticUserMessageId'];
  ownerAgentId: string;
  pageSelections: SendMessageWithContextParams['pageSelections'];
  pendingDirectory: PendingNewTopicDirectory | undefined;
  preserveComposer: SendMessageWithContextParams['preserveComposer'];
  queueHead: SendMessageWithContextParams['queueHead'];
  requestMetadata: Pick<MessageMetadata, 'trigger'> | undefined;
  requestTrigger: MessageMetadata['trigger'] | undefined;
  runtimeType: AgentRuntimeType;
  selectedSkillIds: string[];
  selectedTools: Array<{ identifier: string; name?: string }>;
  sendOriginActiveAgentId: string | null;
  sendOriginActiveGroupId: string | null;
  sendOriginActiveTopicId: string | null;
  sendOriginWorkspaceId: string | null;
  signal: SendMessageWithContextParams['signal'];
  sourceTopic: SendMessageWithContextParams['sourceTopic'];
  stagedDirectory: any;
  stagedProjectId: string | undefined;
  targetInputEditor: ChatInputEditor | null;
  topicListAgentId: string | undefined;
  userMessageMetadata: Record<string, any> | undefined;
  willCreateNewTopic: boolean;
  workspaceScoped: boolean;
}

export interface SendQueueGateReady {
  clientOperations: Array<{
    isAborting?: boolean;
    operationId: string;
    status: string;
    visibleLoadingDone?: boolean;
  }>;
  replaceableGatewayOperationId: string | undefined;
}

export interface OptimisticTurnState {
  abortController: AbortController;
  cleanupTempMessages: (options?: { preserveOptimisticUser?: boolean }) => void;
  clearOptimisticTopicActive: () => void;
  existingTopic: any;
  isOptimisticTopicActive: () => boolean;
  messages: UIChatMessage[];
  newTopicModelOverride?: ChatStore['pendingNewTopicLlm'];
  newTopicModelSnapshot: { model?: string; provider?: ModelProvider | string } | undefined;
  operationId: string;
  optimisticTopic: OptimisticTopicPlaceholder | undefined;
  optimisticTopicMetadata: ChatTopicMetadata | undefined;
  optimisticTopicScope: { agentId?: string; groupId?: string };
  optimisticUserMessage: Pick<
    UIChatMessage,
    'audioList' | 'fileList' | 'imageList' | 'videoList'
  > & {
    metadata?: SendPreflightData['userMessageMetadata'];
  };
  parentId: string | undefined;
  resolveOptimisticTopic: (topicId: string, title?: string) => void;
  restoreComposerAfterFailedSend: (error: unknown) => void;
  restoreUnacceptedVoiceMessageContext: () => void;
  rollbackOptimisticTopic: (action: string) => void;
  sendRunLifecycle: ReturnType<typeof buildRunLifecycle>;
  sendRunScope: RunScope;
  showOptimisticAssistant: () => void;
  tempAssistantId: string;
  tempId: string;
  workingDirectory: string | undefined;
  workingDirectoryConfig: WorkingDirConfig | undefined;
  workingDirectoryMetadata: ChatTopicMetadata | undefined;
}
