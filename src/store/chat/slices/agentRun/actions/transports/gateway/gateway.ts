import {
  AgentStreamClient,
  type AgentStreamClientOptions,
  type AgentStreamEvent,
  type ConnectionStatus,
  createOperationClient,
  type GatewayMuxClient,
  type OperationClient,
  type OperationClientOptions,
} from '@lobechat/agent-gateway-client';
import type { ConversationContext, ExecAgentResult } from '@lobechat/types';

import type { ChatStore } from '@/store/chat/store';
import type { TopicMapScope } from '@/store/chat/utils/topicMapKey';

import { executeGatewayAgentAction } from './executeGatewayAgent';
import {
  buildMemberHandlerFactoryHelper,
  cleanupGatewayConnectionHelper,
  connectToGatewayAction,
  disconnectFromGatewayAction,
  getGatewayServerConfig,
  isGatewayModeEnabledAction,
  warmupGatewayMuxAction,
} from './gatewayConnection';
import {
  clearLocalRunningOperationAction,
  settleAllUnbackedTopicRunsAction,
  settleUnbackedTopicRunsAction,
} from './gatewayTopicSettlement';
import { type GatewayMuxIdentity, getGatewayMux } from './muxRegistry';
import { syncQueuedMessagesFlag } from './queuedMessagesFlag';
import { continueClientLlmWaitAction, reconnectToGatewayOperationAction } from './reconnectGateway';
import * as serverSteerQueue from './serverSteerQueue';
import type {
  ClearLocalRunningOperationParams,
  ConnectGatewayParams,
  ContinueClientLlmWaitParams,
  ExecuteGatewayAgentParams,
  GatewayConnection,
  GatewayMuxFallbackEntry,
  GatewaySetter,
  ReconnectToGatewayOperationParams,
} from './types';
import { watchSubAgentRun, type WatchSubAgentRunParams } from './watchSubAgentRun';

export type { ConnectGatewayParams, GatewayConnection } from './types';

export class GatewayActionImpl {
  readonly #get: () => ChatStore;
  readonly #set: GatewaySetter;

  /** Overridable factory for testing (v1: one socket per operation). */
  createClient: (options: AgentStreamClientOptions) => GatewayConnection['client'] = (options) =>
    new AgentStreamClient(options);

  /**
   * Overridable seams for the multiplexed transport:
   * resolve the page-wide mux for an identity, then adapt one operation on it
   * to the v1 client surface.
   */
  resolveGatewayMux: (identity: GatewayMuxIdentity) => GatewayMuxClient = getGatewayMux;
  createMuxClient: (
    mux: GatewayMuxClient,
    operationId: string,
    options: OperationClientOptions,
  ) => OperationClient = createOperationClient;

  /** Muxes whose `lifecycle` stream already feeds `gatewayFeed`. */
  readonly #feedAttachedMuxes = new WeakSet<GatewayMuxClient>();

  /** Muxes already wired to re-establish their operations on v1. */
  readonly #fallbackAttachedMuxes = new WeakSet<GatewayMuxClient>();

  readonly #muxFallbacks = new Map<string, GatewayMuxFallbackEntry>();

  /** Reconnects still being established, by server operation id. */
  readonly #reconnectsInFlight = new Map<string, Promise<void>>();

  constructor(set: GatewaySetter, get: () => ChatStore, _api?: unknown) {
    void _api;
    this.#set = set;
    this.#get = get;
  }

  /**
   * Connect to the Agent Gateway for a specific operation.
   * Creates an AgentStreamClient, manages its lifecycle, and wires up event callbacks.
   */
  connectToGateway = (params: ConnectGatewayParams): void =>
    connectToGatewayAction(
      {
        cleanupGatewayConnection: (opId) => this.internal_cleanupGatewayConnection(opId),
        connectToGateway: (nextParams) => this.connectToGateway(nextParams),
        createClient: (opts) => this.createClient(opts),
        createMuxClient: (mux, opId, opts) => this.createMuxClient(mux, opId, opts),
        disconnectFromGateway: (opId) => this.disconnectFromGateway(opId),
        fallbackAttachedMuxes: this.#fallbackAttachedMuxes,
        feedAttachedMuxes: this.#feedAttachedMuxes,
        get: this.#get,
        muxFallbacks: this.#muxFallbacks,
        resolveGatewayMux: (identity) => this.resolveGatewayMux(identity),
        set: this.#set,
      },
      params,
    );

  /**
   * Disconnect from the Gateway for a specific operation.
   */
  disconnectFromGateway = (operationId: string): void =>
    disconnectFromGatewayAction(
      this.#get,
      (opId) => this.internal_cleanupGatewayConnection(opId),
      operationId,
    );

  /**
   * Mirror whether a conversation still has messages queued behind its running
   * Gateway run. See {@link syncQueuedMessagesFlag}.
   */
  internal_syncQueuedMessagesFlag = (contextKey: string): void => {
    syncQueuedMessagesFlag(this.#get, contextKey);
  };

  /** Withdraw a queued message (also from the server); `false`: already taken to deliver. */
  withdrawQueuedMessage = (contextKey: string, messageId: string): Promise<boolean> =>
    serverSteerQueue.withdrawQueuedMessage(this.#get, contextKey, messageId);

  /**
   * Get the connection status for a specific operation.
   */
  getGatewayConnectionStatus = (operationId: string): ConnectionStatus | undefined => {
    return this.#get().gatewayConnections[operationId]?.status;
  };

  /**
   * Dial the page-wide mux as soon as the user is in the app, so the session's
   * first run never pays the WebSocket handshake on its critical path.
   */
  warmupGatewayMux = (): void =>
    warmupGatewayMuxAction({
      fallbackAttachedMuxes: this.#fallbackAttachedMuxes,
      feedAttachedMuxes: this.#feedAttachedMuxes,
      get: this.#get,
      muxFallbacks: this.#muxFallbacks,
      resolveGatewayMux: (identity) => this.resolveGatewayMux(identity),
      set: this.#set,
    });

  isGatewayModeEnabled = (agentId?: string): boolean => isGatewayModeEnabledAction(agentId);

  /**
   * Execute agent task via Gateway WebSocket.
   */
  executeGatewayAgent = (params: ExecuteGatewayAgentParams): Promise<ExecAgentResult> =>
    executeGatewayAgentAction(
      {
        buildMemberHandlerFactory: (ctx, opId) => this.buildMemberHandlerFactory(ctx, opId),
        clearLocalRunningOperation: (clearParams) => this.clearLocalRunningOperation(clearParams),
        disconnectFromGateway: (opId) => this.disconnectFromGateway(opId),
        get: this.#get,
      },
      params,
    );

  continueClientLlmWait = (params: ContinueClientLlmWaitParams): Promise<boolean> =>
    continueClientLlmWaitAction(
      {
        get: this.#get,
        reconnectToGatewayOperation: (reconnectParams) =>
          this.reconnectToGatewayOperation(reconnectParams),
      },
      params,
    );

  /** Stream a sub-agent run this tab dispatched but does not drive; see `watchSubAgentRun`. */
  watchSubAgentRun = (params: WatchSubAgentRunParams): (() => void) =>
    watchSubAgentRun(this.#get, params, {
      disconnect: (opId) => this.disconnectFromGateway(opId),
      gatewayUrl: getGatewayServerConfig()?.agentGatewayUrl,
    });

  /**
   * Reconnect to an existing Gateway operation after page reload.
   */
  reconnectToGatewayOperation = (params: ReconnectToGatewayOperationParams): Promise<void> =>
    reconnectToGatewayOperationAction(
      {
        buildMemberHandlerFactory: (ctx, opId) => this.buildMemberHandlerFactory(ctx, opId),
        clearLocalRunningOperation: (clearParams) => this.clearLocalRunningOperation(clearParams),
        get: this.#get,
        reconnectToGatewayOperation: (reconnectParams) =>
          this.reconnectToGatewayOperation(reconnectParams),
        reconnectsInFlight: this.#reconnectsInFlight,
      },
      params,
    );

  private buildMemberHandlerFactory = (
    context: ConversationContext,
    parentOperationId: string,
  ): ((memberOperationId: string) => (event: AgentStreamEvent) => void) =>
    buildMemberHandlerFactoryHelper(this.#get, context, parentOperationId);

  settleUnbackedTopicRuns = (params: {
    agentId?: string;
    groupId?: string;
    scope?: TopicMapScope;
    topicId: string;
  }): Promise<number> =>
    settleUnbackedTopicRunsAction(
      {
        cleanupGatewayConnection: (opId) => this.internal_cleanupGatewayConnection(opId),
        clearLocalRunningOperation: (clearParams) => this.clearLocalRunningOperation(clearParams),
        get: this.#get,
      },
      params,
    );

  settleAllUnbackedTopicRuns = (): Promise<number> =>
    settleAllUnbackedTopicRunsAction(this.#get, (params) => this.settleUnbackedTopicRuns(params));

  private clearLocalRunningOperation = (params: ClearLocalRunningOperationParams): boolean =>
    clearLocalRunningOperationAction(this.#get, params);

  private internal_cleanupGatewayConnection = (operationId: string): void =>
    cleanupGatewayConnectionHelper(this.#set, this.#muxFallbacks, operationId);
}

export type GatewayAction = Pick<GatewayActionImpl, keyof GatewayActionImpl>;
