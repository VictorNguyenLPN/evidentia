import type {
  AgentStreamEvent,
  StreamStartData,
  ToolStateChunkData,
} from '@lobechat/agent-gateway-client';
import type { ConversationContext, UIChatMessage } from '@lobechat/types';

import type { emitClientAgentSignalSourceEvent } from '@/store/chat/slices/agentRun/actions/lifecycle/agentSignalBridge';
import type {
  AgentRunLifecycle,
  RunScope,
} from '@/store/chat/slices/agentRun/actions/lifecycle/types';
import type { ChatStore } from '@/store/chat/store';

import type { createTopicRefreshGate } from './topicRefreshGate';

export type GatewayMessageLike = { id: string; role?: string };
export type HeteroStreamStartData = StreamStartData & { newStep?: boolean };

export interface CreateGatewayEventHandlerParams {
  assistantMessageId: string;
  context: ConversationContext;
  /**
   * Server-side operation id — used to look up the `AgentStreamClient` in
   * `gatewayConnections` so we can `sendToolResult` back over the same WS.
   * Defaults to `operationId` when the caller does not distinguish the two.
   */
  gatewayOperationId?: string;
  operationId: string;
  /**
   * Shared run lifecycle for this run, assembled by the caller (gateway.ts).
   * Only the gateway transport supplies it — it drives the terminal lifecycle
   * (completeRun / afterRunComplete) here. hetero reuses this handler ONLY for
   * per-event message reconciliation; its executor owns the terminal lifecycle
   * (completeRun + notification + queue drain) in `onComplete`, so it omits this
   * and the handler must NOT double-complete or double-notify.
   */
  runLifecycle?: AgentRunLifecycle;
  /**
   * Which transport owns this handler. `gateway` (default) drives the terminal
   * run lifecycle here (completeRun / afterRunComplete). `hetero` reuses the
   * handler ONLY for per-event message reconciliation.
   */
  runtimeType?: 'gateway' | 'hetero';
}

export interface RelayRenderState {
  callId: string;
  content: string;
  messageId: string;
  reasoning: string;
}

export interface GatewayHandlerState {
  accumulatedContent: string;
  accumulatedReasoning: string;
  currentAssistantMessageId: string;
  hasStreamedContent: boolean;
  lastMessagePatchRevision: number;
  lastReasoningSnapshotSeq: number;
  lastStepStartRevision: number;
  lastTextSnapshotSeq: number;
  reasoningOperationId: string | undefined;
  relayRender: RelayRenderState | undefined;
  shouldRefreshWorkViews: boolean;
  snapshotGeneration: { current: number };
  terminalState: 'completed' | 'error' | undefined;
}

export interface GatewayHandlerContext {
  applyPushedSnapshot: (
    messages: UIChatMessage[],
    params: { action?: string; preserveWorks?: boolean },
  ) => void;
  completedToolStateCallIds: Set<string>;
  context: ConversationContext;
  dispatchContext: { operationId: string };
  emitAgentSignal: typeof emitClientAgentSignalSourceEvent;
  endReasoningIfNeeded: () => void;
  enqueue: (fn: () => Promise<void> | void) => Promise<void>;
  gatewayOperationId: string;
  get: () => ChatStore;
  getToolMessageByCallId: (toolCallId: string) => UIChatMessage | undefined;
  lastAppliedToolStateSeqByCallId: Map<string, number>;
  latestToolStateByCallId: Map<string, ToolStateChunkData & { operationId: string }>;
  lifecycleEventBase: {
    context: ConversationContext;
    operationId: string;
    runId: string;
    runScope: RunScope;
    runtimeType: 'gateway';
  };
  operationId: string;
  pendingInterventionToolCallIds: Set<string>;
  refreshGate: ReturnType<typeof createTopicRefreshGate>;
  refreshMessagesFromDb: (options?: {
    isSuperseded?: () => boolean;
    skipWorks?: boolean;
  }) => Promise<UIChatMessage[] | undefined>;
  runLifecycle?: AgentRunLifecycle;
  runtimeType: 'gateway' | 'hetero';
  startReasoningIfNeeded: () => void;
  state: GatewayHandlerState;
  toolStateBootstrapPromiseByCallId: Map<string, Promise<void>>;
  writeTopicStatus: (status: 'running' | 'waitingForHuman') => void;
}

export type StreamStartEvent = Extract<AgentStreamEvent, { type: 'stream_start' }>;
export type StepCompleteEvent = AgentStreamEvent;
