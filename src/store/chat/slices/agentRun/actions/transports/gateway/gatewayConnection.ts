import {
  type AgentStreamClientOptions,
  type AgentStreamEvent,
  type AgentStreamSessionCompletion,
  type ConnectionStatus,
  type GatewayMuxClient,
  isLlmRelayChannelId,
  isSessionTerminalEvent,
  type MuxOpLifecycleMessage,
  type OperationClient,
  type OperationClientOptions,
  type ToolResultPayload,
} from '@lobechat/agent-gateway-client';
import type { ConversationContext } from '@lobechat/types';

import { trackProductUsageEvent } from '@/libs/analytics/productUsageEvent';
import { aiAgentService } from '@/services/aiAgent';
import { getLlmRelayClientId } from '@/services/llmRelay';
import { messageService } from '@/services/message';
import { shareChatService } from '@/services/shareChat';
import { getAgentStoreState } from '@/store/agent';
import { chatConfigByIdSelectors } from '@/store/agent/selectors';
import { operationSelectors } from '@/store/chat/slices/operation/selectors';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { topicMapKey } from '@/store/chat/utils/topicMapKey';
import { getServerConfigStoreState } from '@/store/serverConfig';
import { useUserStore } from '@/store/user';
import { settingsSelectors } from '@/store/user/selectors';
import { canUseGatewayProtocolV2 } from '@/utils/gatewayProtocol';

import { createGatewayEventBuffer } from './gatewayEventBuffer';
import { createGatewayMemberStreamHandler, mergeGroupSnapshot } from './gatewayMemberStreamHandler';
import {
  type GatewayMuxIdentity,
  isGatewayMuxUnavailable,
  markGatewayMuxUnavailable,
} from './muxRegistry';
import { isLocalStopNotice } from './runOperationMetadata';
import { isCompletedRuntimeEnd } from './runtimeEndReason';
import type {
  ConnectGatewayParams,
  GatewayConnection,
  GatewayGetter,
  GatewayMuxFallbackEntry,
  GatewaySetter,
} from './types';

export const GATEWAY_CONNECT_WAIT_MS = 5000;

export const getGatewayServerConfig = () =>
  (typeof window !== 'undefined'
    ? window.global_serverConfigStore?.getState()?.serverConfig
    : undefined) ?? getServerConfigStoreState()?.serverConfig;

export const isSuccessfulGatewayCompletion = (params: {
  authFailed: boolean;
  completion?: AgentStreamSessionCompletion;
  succeeded: boolean;
}): boolean =>
  params.succeeded ||
  (!params.authFailed &&
    params.completion?.source === 'resume_status' &&
    params.completion.status === 'completed');

/** Resolve once the connection reads `connected`, or after a bounded wait. */
export const waitForGatewayConnected = async (
  readStatus: () => ConnectionStatus | undefined,
): Promise<boolean> => {
  const deadline = Date.now() + GATEWAY_CONNECT_WAIT_MS;
  while (readStatus() !== 'connected' && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return readStatus() === 'connected';
};

export interface GatewayConnectionDeps {
  cleanupGatewayConnection: (operationId: string) => void;
  connectToGateway: (params: ConnectGatewayParams) => void;
  createClient: (options: AgentStreamClientOptions) => GatewayConnection['client'];
  createMuxClient: (
    mux: GatewayMuxClient,
    operationId: string,
    options: OperationClientOptions,
  ) => OperationClient;
  disconnectFromGateway: (operationId: string) => void;
  fallbackAttachedMuxes: WeakSet<GatewayMuxClient>;
  feedAttachedMuxes: WeakSet<GatewayMuxClient>;
  get: GatewayGetter;
  muxFallbacks: Map<string, GatewayMuxFallbackEntry>;
  resolveGatewayMux: (identity: GatewayMuxIdentity) => GatewayMuxClient;
  set: GatewaySetter;
}

const followUnownedRun = (get: GatewayGetter, lifecycle: MuxOpLifecycleMessage): void => {
  const { agentId, groupId, parentOperationId, topicId } = lifecycle.meta ?? {};
  if (!agentId || !topicId) return;

  const state = get();
  if (state.gatewayConnections[lifecycle.operationId]) return;

  if (lifecycle.status === 'running' && !parentOperationId) {
    if (operationSelectors.isInputLoadingByContext({ agentId, topicId })(state)) return;

    state.refreshTopic(topicMapKey({ agentId, groupId })).catch(console.error);
    return;
  }

  const ended =
    lifecycle.status === 'completed' ||
    lifecycle.status === 'error' ||
    lifecycle.status === 'interrupted';

  if (!parentOperationId) {
    if (isLocalStopNotice(state.operations, lifecycle)) return;
    if (ended && !operationSelectors.isInputLoadingByContext({ agentId, topicId })(state)) {
      state.refreshMessages({ agentId, topicId }).catch(console.error);
      state.refreshTopic(topicMapKey({ agentId, groupId })).catch(console.error);
    }
    return;
  }

  if (lifecycle.status === 'running' || ended) state.refreshThreads(topicId).catch(console.error);
  if (ended && !state.gatewayConnections[parentOperationId]) {
    state.refreshMessages({ agentId, topicId }).catch(console.error);
  }
};

export const attachGatewayFeed = (
  deps: Pick<GatewayConnectionDeps, 'feedAttachedMuxes' | 'get' | 'set'>,
  mux: GatewayMuxClient,
): void => {
  if (deps.feedAttachedMuxes.has(mux)) return;
  deps.feedAttachedMuxes.add(mux);
  mux.on('lifecycle', (lifecycle: MuxOpLifecycleMessage) => {
    if (isLlmRelayChannelId(lifecycle.operationId)) return;
    const previousStatus = deps.get().gatewayFeed[lifecycle.operationId]?.status;
    deps.set(
      (state) => ({
        gatewayFeed: {
          ...state.gatewayFeed,
          [lifecycle.operationId]: {
            at: lifecycle.at,
            meta: lifecycle.meta ? { ...lifecycle.meta } : undefined,
            status: lifecycle.status,
          },
        },
      }),
      false,
      'gateway/lifecycle',
    );
    if (lifecycle.status !== previousStatus) followUnownedRun(deps.get, lifecycle);
  });
};

const deliverOnConnect = (
  get: GatewayGetter,
  operationId: string,
  results: ToolResultPayload[],
): void => {
  const client = get().gatewayConnections[operationId]?.client;
  if (!client) return;

  let remaining = results;
  const flush = () => {
    if (remaining.length === 0) return;
    remaining = remaining.filter((result) => !client.sendToolResult(result));
  };
  client.on('connected', flush);
  if (get().gatewayConnections[operationId]?.status === 'connected') flush();
};

export const attachMuxFallback = (
  deps: Pick<GatewayConnectionDeps, 'fallbackAttachedMuxes' | 'get' | 'muxFallbacks'>,
  mux: GatewayMuxClient,
  identity: GatewayMuxIdentity,
): void => {
  if (deps.fallbackAttachedMuxes.has(mux)) return;
  deps.fallbackAttachedMuxes.add(mux);
  mux.on('unavailable', (reason) => {
    markGatewayMuxUnavailable(identity);
    const affected = [...deps.muxFallbacks.entries()].filter(([, entry]) => entry.mux === mux);
    for (const [operationId] of affected) deps.muxFallbacks.delete(operationId);
    // Telemetry must never be what keeps a run from recovering.
    void trackProductUsageEvent({
      name: 'gateway_transport_fallback',
      properties: { operation_count: affected.length, reason },
    }).catch(() => {});
    for (const [operationId, entry] of affected) {
      const pendingToolResults = mux.takePendingToolResults(operationId);
      try {
        entry.redial();
      } catch (error) {
        console.error('[Gateway] failed to fall back to the v1 transport:', error);
        continue;
      }
      if (pendingToolResults.length > 0) {
        deliverOnConnect(deps.get, operationId, pendingToolResults);
      }
    }
  });
};

export const connectToGatewayAction = (
  deps: GatewayConnectionDeps,
  params: ConnectGatewayParams,
): void => {
  const {
    cleanupGatewayConnection,
    connectToGateway,
    createClient,
    createMuxClient,
    disconnectFromGateway,
    get,
    muxFallbacks,
    resolveGatewayMux,
    set,
  } = deps;
  const {
    agentShareId,
    executor,
    operationId,
    gatewayUrl,
    token,
    topicId,
    lastEventId,
    localOperationId,
    onEvent,
    onSessionComplete,
    onSilentEnd,
    resumeOnConnect,
  } = params;

  // A handoff ends the old subscription, not the server run. Silence its
  // callbacks before disconnect() can trigger a terminal/silent-end reconcile.
  get().gatewayConnections[operationId]?.supersede?.();
  disconnectFromGateway(operationId);

  if (localOperationId) {
    const operations = Object.values(get().operations ?? {});
    const retired = new Set(
      operations
        .filter(
          (op) =>
            op.id !== localOperationId &&
            op.type === 'execServerAgentRuntime' &&
            op.metadata.serverOperationId === operationId,
        )
        .map((op) => op.id),
    );
    const retire = (id: string): void => {
      if (id === localOperationId) return;
      for (const child of operations.filter((op) => op.parentOperationId === id)) retire(child.id);
      if (get().operations[id]?.status === 'running') get().completeOperation(id);
    };
    retired.forEach(retire);
  }

  let superseded = false;

  const muxIdentity: GatewayMuxIdentity = { agentShareId, gatewayUrl };
  const useGatewayMux = canUseGatewayProtocolV2() && !isGatewayMuxUnavailable(muxIdentity);
  let muxClient: OperationClient | undefined;
  if (useGatewayMux) {
    const mux = resolveGatewayMux(muxIdentity);
    attachGatewayFeed(deps, mux);
    attachMuxFallback(deps, mux, muxIdentity);
    const operationMuxClient = createMuxClient(mux, operationId, {
      executor,
      ...(lastEventId && { lastEventId }),
      resumeOnConnect,
    });
    muxClient = operationMuxClient;
    muxFallbacks.set(operationId, {
      mux,
      redial: () =>
        connectToGateway({
          ...params,
          lastEventId: operationMuxClient.lastEventId || lastEventId,
          resumeOnConnect: true,
        }),
    });
  }
  const client: GatewayConnection['client'] =
    muxClient ??
    createClient({
      ...(!agentShareId && { clientId: getLlmRelayClientId() }),
      gatewayUrl,
      ...(lastEventId && { lastEventId }),
      operationId,
      resumeOnConnect,
      token,
    });

  // Track connection in store
  set(
    (state) => ({
      gatewayConnections: {
        ...state.gatewayConnections,
        [operationId]: {
          client,
          status: 'connecting',
          supersede: () => {
            eventBuffer.flush();
            superseded = true;
          },
        },
      },
    }),
    false,
    'connectToGateway',
  );

  // Wire up status changes
  client.on('status_changed', (status) => {
    if (superseded) return;
    set(
      (state) => {
        const conn = state.gatewayConnections[operationId];
        if (!conn) return state;
        return {
          gatewayConnections: { ...state.gatewayConnections, [operationId]: { ...conn, status } },
        };
      },
      false,
      'gateway/statusChanged',
    );
  });

  let receivedTerminalEvent = false;
  let terminalSucceeded = false;
  let sessionCompleted = false;
  const eventBuffer = createGatewayEventBuffer((event) => onEvent?.(event));
  const fireSessionComplete = (opts?: {
    authFailed?: boolean;
    completion?: AgentStreamSessionCompletion;
  }) => {
    if (superseded || sessionCompleted) return;
    sessionCompleted = true;
    eventBuffer.flush();
    onSessionComplete?.({
      authFailed: opts?.authFailed ?? false,
      completion: opts?.completion,
      succeeded: terminalSucceeded,
      terminalReceived: receivedTerminalEvent,
    });
  };

  client.on('agent_event', (event) => {
    if (superseded) return;
    const isOwnOp = !event.operationId || event.operationId === operationId;
    if (isOwnOp && isSessionTerminalEvent(event)) {
      receivedTerminalEvent = true;
    }
    if (
      isOwnOp &&
      event.type === 'agent_runtime_end' &&
      isCompletedRuntimeEnd((event.data as { reason?: string } | undefined)?.reason)
    ) {
      terminalSucceeded = true;
    }
    eventBuffer.push(event);
  });

  muxClient?.on('resume_complete', ({ gap }) => {
    if (superseded || !gap) return;
    eventBuffer.push({
      data: { reason: 'resume_gap' },
      operationId,
      stepIndex: 0,
      timestamp: Date.now(),
      type: 'notify_update',
    });
  });

  // Handle session completion
  client.on('session_complete', (completion) => {
    if (superseded) return;
    cleanupGatewayConnection(operationId);
    fireSessionComplete({ completion });
  });

  let silentEndReconciling = false;
  let silentEndRetryArmed = false;

  const cleanupOwnConnection = (): void => {
    if (get().gatewayConnections[operationId]?.client !== client) return;
    cleanupGatewayConnection(operationId);
  };

  const reconcileSilentEnd = (): void => {
    if (superseded || receivedTerminalEvent || sessionCompleted) return;
    if (!onSilentEnd || silentEndReconciling) return;
    silentEndReconciling = true;
    void Promise.resolve()
      .then(() => onSilentEnd())
      .then((runOver) => {
        if (superseded) return;
        if (!runOver) {
          silentEndRetryArmed = true;
          return;
        }
        silentEndRetryArmed = false;
        eventBuffer.push({
          data: { reason: 'silent_end' },
          operationId,
          stepIndex: 0,
          timestamp: Date.now(),
          type: 'notify_update',
        });
        fireSessionComplete();
        client.disconnect();
        cleanupOwnConnection();
      })
      .catch((error) => {
        console.error('[Gateway] Silent-end reconcile failed:', error);
      })
      .finally(() => {
        silentEndReconciling = false;
      });
  };

  client.on('disconnected', () => {
    if (superseded) return;
    cleanupOwnConnection();
    if (receivedTerminalEvent) {
      fireSessionComplete();
      return;
    }
    reconcileSilentEnd();
  });

  client.on('connected', () => {
    if (!silentEndRetryArmed) return;
    reconcileSilentEnd();
  });

  client.on('reconnecting', () => reconcileSilentEnd());
  client.on('status_changed', (status) => {
    if (status === 'disconnected') reconcileSilentEnd();
  });

  client.on('auth_failed', (reason) => {
    if (superseded) return;
    console.error(`[Gateway] Auth failed for operation ${operationId}: ${reason}`);
    cleanupGatewayConnection(operationId);
    fireSessionComplete({ authFailed: true });
  });

  client.on('auth_expired', async () => {
    if (superseded) return;
    try {
      const { token: fresh } = agentShareId
        ? await shareChatService.refreshGatewayToken(agentShareId, topicId)
        : await aiAgentService.refreshGatewayToken(topicId);
      if (superseded) return;
      client.updateToken(fresh);
      await client.reconnect();
    } catch (error) {
      console.error(`[Gateway] Token refresh failed for operation ${operationId}:`, error);
      if (superseded) return;
      client.disconnect();
      cleanupGatewayConnection(operationId);
      fireSessionComplete({ authFailed: true });
    }
  });

  client.connect();
};

export const disconnectFromGatewayAction = (
  get: GatewayGetter,
  cleanupGatewayConnection: (operationId: string) => void,
  operationId: string,
): void => {
  const conn = get().gatewayConnections[operationId];
  if (!conn) return;

  conn.client.disconnect();
  cleanupGatewayConnection(operationId);
};

export const warmupGatewayMuxAction = (
  deps: Pick<
    GatewayConnectionDeps,
    | 'fallbackAttachedMuxes'
    | 'feedAttachedMuxes'
    | 'get'
    | 'muxFallbacks'
    | 'resolveGatewayMux'
    | 'set'
  >,
): void => {
  if (!canUseGatewayProtocolV2()) return;
  const serverConfig = getGatewayServerConfig();
  if (!serverConfig?.agentGatewayUrl || !serverConfig.enableGatewayMode) return;

  const identity: GatewayMuxIdentity = { gatewayUrl: serverConfig.agentGatewayUrl };
  if (isGatewayMuxUnavailable(identity)) return;

  const mux = deps.resolveGatewayMux(identity);
  attachGatewayFeed(deps, mux);
  attachMuxFallback(deps, mux, identity);
  mux.connect().catch(() => {
    // The mux keeps retrying with backoff; failures surface on its own
    // `error` / `reconnecting` listeners.
  });
};

export const isGatewayModeEnabledAction = (agentId?: string): boolean => {
  const serverConfig = getGatewayServerConfig();
  const agentState = getAgentStoreState();
  const resolvedAgentId = agentId ?? agentState.activeAgentId;
  const agentDisableGatewayMode = resolvedAgentId
    ? chatConfigByIdSelectors.getChatConfigById(resolvedAgentId)(agentState).disableGatewayMode
    : undefined;
  const defaultDisableGatewayMode = settingsSelectors.defaultAgentConfig(useUserStore.getState())
    .chatConfig?.disableGatewayMode;
  const disableGatewayMode = agentDisableGatewayMode ?? defaultDisableGatewayMode;

  return (
    !!serverConfig?.agentGatewayUrl &&
    !!serverConfig.enableGatewayMode &&
    disableGatewayMode !== true
  );
};

export const buildMemberHandlerFactoryHelper = (
  get: GatewayGetter,
  context: ConversationContext,
  parentOperationId: string,
): ((memberOperationId: string) => (event: AgentStreamEvent) => void) => {
  const liveMessageIds = new Set<string>();
  const bucketKey = messageMapKey({
    agentId: context.agentId ?? '',
    groupId: context.groupId,
    scope: context.scope,
    threadId: context.threadId,
    topicId: context.topicId,
  });
  const refreshGroup = () =>
    messageService.getMessages(context).then((messages) => {
      const current = get().dbMessagesMap[bucketKey] ?? [];
      get().replaceMessages(mergeGroupSnapshot(messages, current, liveMessageIds), {
        context,
      });
    });
  let hydration: Promise<void> | undefined;
  const ensureGroupHydrated = () => {
    if (!hydration) hydration = refreshGroup().catch(() => {});
    return hydration;
  };

  return (memberOperationId: string) =>
    createGatewayMemberStreamHandler(get, {
      context,
      ensureGroupHydrated,
      liveMessageIds,
      memberOperationId,
      parentOperationId,
      refreshGroup,
    });
};

export const cleanupGatewayConnectionHelper = (
  set: GatewaySetter,
  muxFallbacks: Map<string, GatewayMuxFallbackEntry>,
  operationId: string,
): void => {
  muxFallbacks.delete(operationId);
  set(
    (state) => {
      const { [operationId]: _, ...rest } = state.gatewayConnections;
      return { gatewayConnections: rest };
    },
    false,
    'gateway/cleanup',
  );
};
