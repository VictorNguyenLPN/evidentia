import type { AgentStreamEvent } from '@lobechat/agent-gateway-client';
import type {
  HeteroAttachedFileRef,
  MainAgentRunState,
  SubagentRunSnapshot,
} from '@lobechat/heterogeneous-agents';
import type {
  ContextSelection,
  ConversationContext,
  HeterogeneousProviderConfig,
  PageSelection,
  WorkingDirConfig,
} from '@lobechat/types';

import type { MessageQueryContext } from '@/services/message';
import type { ChatStore } from '@/store/chat/store';

import type { buildRunLifecycle } from '../../../lifecycle/buildRunLifecycle';
import type { RunScope } from '../../../lifecycle/types';
import type { createGatewayEventHandler } from '../../gateway/gatewayEventHandler';
import type { LocalRunFeeClaim } from '../localRunFee';
import type { LocalSteer } from '../localSteer';
import type { createMessageWriteBatcher, ToolMessageUpdateOperation } from '../messageWriteBatcher';
import type { createPendingCreateLedger } from '../pendingCreateLedger';
import type { createShellWorkScan } from '../shellWorkScan';
import type { SubagentStoreDispatcher } from '../subagentStoreDispatcher';
import type { createToolStateSnapshotClaimer } from '../toolStateSnapshot';

export interface HeterogeneousAgentExecutorParams {
  assistantMessageId: string;
  /**
   * Non-image attachments from the user message. No CLI accepts them as content
   * blocks, so they are appended to the prompt as download links.
   */
  attachedFiles?: HeteroAttachedFileRef[];
  context: ConversationContext;
  contextSelections?: ContextSelection[];
  /** Continues a run that already paid its fee (restart recovery, continue-after-error). */
  continuesRun?: boolean;
  heterogeneousProvider: HeterogeneousProviderConfig;
  /** Image attachments from user message — passed to Main for vision support */
  imageList?: Array<{ id: string; url: string }>;
  message: string;
  operationId: string;
  pageSelections?: PageSelection[];
  /**
   * Replay the last turn of the topic's on-disk CLI transcript instead of
   * spawning the CLI (desktop restart recovery). Requires `resumeSessionId`.
   */
  replayTranscript?: boolean;
  /** Claude profile root the interrupted run's transcript was written under. */
  replayTranscriptConfigDir?: string;
  /** ISO spawn time of the interrupted run; pins the replay to that run's own turn. */
  replayTranscriptStartedAt?: string;
  /** CC session ID from previous execution in this topic (for --resume) */
  resumeBindingKey?: string;
  resumeSessionId?: string;
  /** Internal: the fee claim a resume-fallback retry inherits from its run. */
  runFee?: LocalRunFeeClaim;
  workingDirectory?: string;
  workingDirectoryConfig?: WorkingDirConfig;
  workspaceId?: string | null; // workspace the run started in (null = personal)
}

export interface HeterogeneousAgentExecutionOutcome {
  /** Present when the run was a transcript replay; see `replayTranscript`. */
  replay?: {
    /** False when the replayed turn was cut off and a `--resume` continuation is still owed. */
    complete: boolean;
    recordCount: number;
  };
  /**
   * The run ended on a terminal error the executor already persisted and did
   * NOT rethrow. Callers that judge success by the promise resolving — restart
   * recovery reporting a continuation — have to read this instead.
   */
  terminalError?: boolean;
}

export interface MessageBatchMutationResult {
  results?: Array<{ error?: string; index: number; success: boolean }>;
  success?: boolean;
}

export interface HeteroRunContext {
  abortSignal: AbortSignal | undefined;
  adapterType: HeterogeneousProviderConfig['type'];
  assistantMessageId: string;
  claimToolStateSnapshot: ReturnType<typeof createToolStateSnapshotClaimer>;
  context: ConversationContext;
  eventHandler: ReturnType<typeof createGatewayEventHandler>;
  get: () => ChatStore;
  heterogeneousProvider: HeterogeneousProviderConfig;
  isAborted: () => boolean;
  messageWriteBatcher: ReturnType<typeof createMessageWriteBatcher>;
  messageWriteCtx: MessageQueryContext;
  operationId: string;
  pendingCreateLedger: ReturnType<typeof createPendingCreateLedger>;
  runLifecycle: ReturnType<typeof buildRunLifecycle>;
  runScope: RunScope;
  serverDefaultConfiguredModel: string | undefined;
  shellWorkScan: ReturnType<typeof createShellWorkScan>;
  updateTopicMetadata: ChatStore['updateTopicMetadata'];
  workingDirectory: string | undefined;
  workingDirectoryConfig: WorkingDirConfig | undefined;
  workspaceId: string | null | undefined;
}

export interface HeteroRunState {
  activeSessionBindingKey: string;
  completed: boolean;
  completedToolStateCallIds: Set<string>;
  completionCallbackPromise: Promise<void> | null;
  deferredTerminalEvent: AgentStreamEvent | null;
  fallbackPromise: Promise<void> | undefined;
  heteroSessionId: string | undefined;
  ipcRunSessionId: string | undefined;
  localSteer: LocalSteer | undefined;
  mainState: MainAgentRunState;
  mainToolCallIds: Set<string>;
  outcome: HeterogeneousAgentExecutionOutcome | undefined;
  pendingMainFlush: Map<string, Record<string, any>>;
  pendingResumeSessionId: string | undefined;
  pendingStepTransition: boolean;
  pendingSubagentFlush: Map<string, { content?: string; messageId: string; reasoning?: string }>;
  pendingToolFlush: Map<string, ToolMessageUpdateOperation['value']>;
  persistedResumeSessionId: string | undefined;
  persistQueue: Promise<void>;
  resumeFallbackTriggered: boolean;
  resumeSessionPersistQueue: Promise<void>;
  runExternalAccountId: string | undefined;
  runFee: LocalRunFeeClaim;
  runIdentitySettled: Promise<unknown>;
  sawStreamedEvent: boolean;
  subagentThreads: Map<string, { stream: SubagentStoreDispatcher; subOperationId: string }>;
  terminalErrorPersisted: boolean;
  terminalEventWaiters: Array<() => void>;
  terminalToolMessageIds: Set<string>;
  toolMsgIdByCallId: Map<string, string>;
  toolThreadIdByCallId: Map<string, string>;
  unregisterTaskStopper: (() => void) | undefined;
  unsubscribe: (() => void) | undefined;
}

export type RehydrateSnapshots = SubagentRunSnapshot[];
