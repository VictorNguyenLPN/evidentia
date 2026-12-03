import { type ConversationContext } from '@lobechat/types';

import { type ChatInputEditor } from '@/features/ChatInput';
import {
  type AgentInterventionSourceAction,
  type ResolveAgentInterventionBySourceResult,
} from '@/services/aiAgent';
import { type OptimisticUpdateContext } from '@/store/chat/slices/message/actions/optimisticUpdate';
import { type ChatStore } from '@/store/chat/store';
import { type StoreSetter } from '@/store/types';

import { createInterventionProjection } from '../interventionProjection';
import {
  setInterventionAnswersAction,
  setInterventionDraftAction,
  submitHeteroInterventionAction,
} from './heteroIntervention';
import {
  cancelSendMessageInServerAction,
  clearSendMessageErrorAction,
  stopGenerateMessageAction,
  switchMessageBranchAction,
} from './sendControl';
import { tryResolveAgentInterventionBySourceAction } from './sourceResolution';
import {
  approveAllToolCallsAction,
  approveToolCallingAction,
  stopPendingApprovalAction,
} from './toolApproval';
import {
  cancelToolInteractionAction,
  skipToolInteractionAction,
  submitToolInteractionAction,
} from './toolInteraction';
import { rejectAndContinueToolCallingAction, rejectToolCallingAction } from './toolRejection';

/**
 * Actions for controlling conversation operations like cancellation and error handling
 */

type Setter = StoreSetter<ChatStore>;

export const conversationControl = (set: Setter, get: () => ChatStore, _api?: unknown) =>
  new ConversationControlActionImpl(set, get, _api);

export class ConversationControlActionImpl {
  readonly #get: () => ChatStore;
  /** Stable generic claim key shared by retries of one active Web action. */
  readonly #interventionResolutionRequestIds = new Map<string, string>();
  /** Stable per-intervention idempotency key reused by transport retries. */
  readonly #heteroResolutionRequestIds = new Map<string, string>();
  readonly #interventions = createInterventionProjection(() => this.#get());

  constructor(set: Setter, get: () => ChatStore, _api?: unknown) {
    void _api;
    void set;
    this.#get = get;
  }

  /**
   * Resolve an active Gateway card through the same durable generic claim as
   * Mobile/notifications. Returns false only when the deployment has no
   * generic intervention store, allowing the existing OSS path to continue.
   */
  tryResolveAgentInterventionBySource = (params: {
    action: AgentInterventionSourceAction;
    context?: ConversationContext;
    toolMessageIds: string[];
  }): Promise<ResolveAgentInterventionBySourceResult> =>
    tryResolveAgentInterventionBySourceAction(
      {
        get: this.#get,
        interventions: this.#interventions,
        resolutionRequestIds: this.#interventionResolutionRequestIds,
      },
      params,
    );

  stopGenerateMessage = (): void => stopGenerateMessageAction(this.#get);

  cancelSendMessageInServer = (
    target?: string | ConversationContext,
    editor?: ChatInputEditor | null,
  ): void => cancelSendMessageInServerAction(this.#get, target, editor);

  clearSendMessageError = (): void => clearSendMessageErrorAction(this.#get);

  switchMessageBranch = (
    messageId: string,
    branchIndex: number,
    context?: OptimisticUpdateContext,
  ): Promise<void> => switchMessageBranchAction(this.#get, messageId, branchIndex, context);

  approveToolCalling = (
    toolMessageId: string,
    assistantGroupId: string,
    context?: ConversationContext,
    options?: {
      editedArguments?: Record<string, unknown>;
      onLegacyEditFallback?: () => Promise<void>;
      rememberToolKey?: string;
    },
  ): Promise<void> =>
    approveToolCallingAction(
      {
        get: this.#get,
        interventions: this.#interventions,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageId,
      assistantGroupId,
      context,
      options,
    );

  /** Stop the authoritative sealed batch; a parked run no longer has an active client operation. */
  stopPendingApproval = (toolMessageIds: string[], context?: ConversationContext): Promise<void> =>
    stopPendingApprovalAction(
      {
        get: this.#get,
        interventions: this.#interventions,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageIds,
      context,
    );

  approveAllToolCalls = (toolMessageIds: string[], context?: ConversationContext): Promise<void> =>
    approveAllToolCallsAction(
      {
        approveToolCalling: this.approveToolCalling,
        get: this.#get,
        interventions: this.#interventions,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageIds,
      context,
    );

  submitToolInteraction = (
    toolMessageId: string,
    response: Record<string, unknown>,
    context?: ConversationContext,
    options?: {
      agentInterventionAction?: Extract<
        AgentInterventionSourceAction,
        { type: 'submit_answers' | 'submit_custom' }
      >;
      createUserMessage?: boolean;
      pluginState?: Record<string, unknown>;
      prepareLegacyFallback?: () => Promise<{
        createUserMessage?: boolean;
        pluginState?: Record<string, unknown>;
        response: Record<string, unknown>;
        toolResultContent?: string;
      }>;
      toolResultContent?: string;
    },
  ): Promise<void> =>
    submitToolInteractionAction(
      {
        get: this.#get,
        stopPendingApproval: this.stopPendingApproval,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageId,
      response,
      context,
      options,
    );

  skipToolInteraction = (
    toolMessageId: string,
    reason?: string,
    context?: ConversationContext,
    options?: { onLegacyFallback?: () => Promise<void> },
  ): Promise<void> =>
    skipToolInteractionAction(
      {
        get: this.#get,
        stopPendingApproval: this.stopPendingApproval,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageId,
      reason,
      context,
      options,
    );

  cancelToolInteraction = (
    toolMessageId: string,
    context?: ConversationContext,
    options?: { onLegacyFallback?: () => Promise<void> },
  ): Promise<void> =>
    cancelToolInteractionAction(
      {
        get: this.#get,
        stopPendingApproval: this.stopPendingApproval,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageId,
      context,
      options,
    );

  /**
   * Resolve a heterogeneous-runtime intervention (CC AskUserQuestion, …).
   */
  submitHeteroIntervention = (
    toolMessageId: string,
    actionType: 'submit' | 'skip' | 'cancel',
    payload?: Record<string, unknown>,
    context?: ConversationContext,
  ): Promise<void> =>
    submitHeteroInterventionAction(
      {
        get: this.#get,
        heteroResolutionRequestIds: this.#heteroResolutionRequestIds,
        interventions: this.#interventions,
        setInterventionAnswers: this.setInterventionAnswers,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      toolMessageId,
      actionType,
      payload,
      context,
    );

  setInterventionDraft = (toolMessageId: string, draft: Record<string, unknown>): void =>
    setInterventionDraftAction(this.#get, toolMessageId, draft);

  setInterventionAnswers = (
    toolMessageId: string,
    answers: Record<string, unknown>,
    context?: OptimisticUpdateContext,
    options?: { persist?: boolean },
  ): Promise<void> =>
    setInterventionAnswersAction(this.#get, toolMessageId, answers, context, options);

  rejectToolCalling = (
    messageId: string,
    reason?: string,
    context?: ConversationContext,
  ): Promise<void> =>
    rejectToolCallingAction(
      {
        get: this.#get,
        interventions: this.#interventions,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      messageId,
      reason,
      context,
    );

  rejectAndContinueToolCalling = (
    messageId: string,
    reason?: string,
    context?: ConversationContext,
  ): Promise<void> =>
    rejectAndContinueToolCallingAction(
      {
        get: this.#get,
        interventions: this.#interventions,
        tryResolveAgentInterventionBySource: this.tryResolveAgentInterventionBySource,
      },
      messageId,
      reason,
      context,
    );
}

export type ConversationControlAction = Pick<
  ConversationControlActionImpl,
  keyof ConversationControlActionImpl
>;
