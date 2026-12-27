// Disable the auto sort key eslint rule to make the code more logic and readable
import { RequestTrigger, toComposerUserMessage } from '@lobechat/types';
import { generateEntityId } from '@lobechat/utils';

import {
  canAskForWebSearch,
  requestWebSearchConsent,
} from '@/features/Conversation/webSearchConsent/request';
import { resolveUserInterventionConfig } from '@/store/chat/slices/agentRun/actions/transports/gateway/execRequest';
import { type ChatStore } from '@/store/chat/store';
import { type StoreSetter } from '@/store/types';

import { type ContextCompressionOptions, executeContextCompression } from './compression';
import { setupOptimisticTurn } from './optimisticTurn';
import { executeClientTurn } from './sendClientTurn';
import { executeGatewayTurn } from './sendGatewayTurn';
import { executeHeteroTurn } from './sendHeteroTurn';
import { createNotificationController, prepareSendPreflight } from './sendPreflight';
import { checkAndEnqueueOrDrainTurn } from './sendQueueGate';
import { submitFirstSendWorktree } from './submitFirstSendWorktree';
import type { SendMessageResult, SendMessageWithContextParams } from './types';
import { throwIfSendAborted } from './utils';

export type { SendMessageResult, SendMessageWithContextParams } from './types';

type Setter = StoreSetter<ChatStore>;
export const conversationLifecycle = (set: Setter, get: () => ChatStore, _api?: unknown) =>
  new ConversationLifecycleActionImpl(set, get, _api);

export class ConversationLifecycleActionImpl {
  readonly #get: () => ChatStore;

  constructor(set: Setter, get: () => ChatStore, _api?: unknown) {
    void _api;
    void set;
    this.#get = get;
  }

  sendMessage = async (
    params: SendMessageWithContextParams,
  ): Promise<SendMessageResult | undefined> => {
    throwIfSendAborted(params.signal);

    const notify = createNotificationController(this.#get, {
      onMessageAccepted: params.onMessageAccepted,
      onMessagePersisted: params.onMessagePersisted,
    });

    const preflightResult = await prepareSendPreflight(this.#get, params);
    if (preflightResult.kind === 'handled') return;
    const preflight = preflightResult.data;

    const queueGateResult = await checkAndEnqueueOrDrainTurn(this.#get, preflight, notify);
    if (queueGateResult.kind === 'handled') return;
    const queueGate = queueGateResult.data;

    const topicId = preflight.operationContext.topicId;
    const trigger = preflight.requestMetadata?.trigger;
    const requiresWebAssessment =
      !!topicId &&
      (!trigger || trigger === RequestTrigger.Chat) &&
      !preflight.onlyAddUserMessage &&
      !preflight.firstSendWorktree &&
      !preflight.context.groupId &&
      !preflight.directMentionRoute &&
      !preflight.hasMentionedAgents &&
      !preflight.heterogeneousProvider &&
      !preflight.operationContext.documentId &&
      !preflight.contextSelections?.some(({ source }) => source !== 'text') &&
      !preflight.pageSelections?.length &&
      !preflight.localFileReferences.length &&
      !preflight.selectedSkillIds.length &&
      !preflight.selectedTools.length &&
      canAskForWebSearch(preflight.agentId, preflight.message);
    const optimistic = await setupOptimisticTurn(
      this.#get,
      preflight,
      notify,
      requiresWebAssessment,
    );

    if (requiresWebAssessment) {
      const signal = optimistic.abortController.signal;
      const { audioList, imageList, videoList, fileList } = optimistic.optimisticUserMessage;
      const hasOtherMedia =
        audioList?.length ||
        imageList?.length ||
        videoList?.length ||
        (preflight.files?.length && !fileList?.length);
      const receipt = hasOtherMedia
        ? undefined
        : await requestWebSearchConsent({
            attachments: optimistic.optimisticUserMessage,
            agentId: preflight.agentId,
            messageId: optimistic.tempId,
            question: preflight.message,
            scope: `topic:${topicId}`,
            signal,
          });
      if (signal.aborted) {
        optimistic.cleanupTempMessages({
          preserveOptimisticUser: Boolean(preflight.optimisticUserMessageId),
        });
        notify.detachUnacceptedCallerAbort();
        optimistic.rollbackOptimisticTopic('sendMessage/rollbackOptimisticTopic');
        optimistic.restoreUnacceptedVoiceMessageContext();
        return;
      }
      if (receipt)
        preflight.userMessageMetadata = {
          ...preflight.userMessageMetadata,
          webSearchReceipt: receipt,
        };
      optimistic.showOptimisticAssistant();
    }

    if (
      preflight.firstSendWorktree &&
      preflight.willCreateNewTopic &&
      preflight.ownerAgentId === preflight.agentId
    ) {
      return submitFirstSendWorktree(this.#get, {
        abandon: (error) => {
          optimistic.restoreComposerAfterFailedSend(error);
          optimistic.cleanupTempMessages({
            preserveOptimisticUser: Boolean(preflight.optimisticUserMessageId),
          });
          notify.detachUnacceptedCallerAbort();
          optimistic.rollbackOptimisticTopic('sendMessage/worktreeSubmissionFailed');
          optimistic.restoreUnacceptedVoiceMessageContext();
        },
        accepted: () => notify.hasNotifiedAccepted(),
        complete: () => {
          optimistic.clearOptimisticTopicActive();
          optimistic.cleanupTempMessages({ preserveOptimisticUser: true });
        },
        mintedTopicId: preflight.mintedTopicId,
        onMessagePersisted: notify.notifyMessagePersisted,
        onTopicCreated: preflight.context.isolatedTopic ? preflight.onTopicCreated : undefined,
        operationId: optimistic.operationId,
        request: () => ({
          ...preflight.newTopicProject,
          agentId: preflight.agentId,
          assistantMessageId: optimistic.tempAssistantId,
          fileIds: preflight.fileIdList,
          mentionedAgents: preflight.hasMentionedAgents ? preflight.mentionedAgents : undefined,
          prompt: preflight.message,
          selectedSkillIds: preflight.selectedSkillIds,
          selectedToolIds: preflight.selectedTools.map(({ identifier }) => identifier),
          topicId: preflight.mintedTopicId ?? generateEntityId('topics'),
          userInterventionConfig: resolveUserInterventionConfig(),
          userMessage: toComposerUserMessage({
            editorData: preflight.editorData,
            metadata: preflight.userMessageMetadata,
          }),
          userMessageId: optimistic.tempId,
          worktree: preflight.firstSendWorktree!,
        }),
        scope: optimistic.optimisticTopicScope,
        workspaceId: preflight.sendOriginWorkspaceId,
      });
    }

    if (preflight.runtimeType === 'hetero' && preflight.heterogeneousProvider) {
      return executeHeteroTurn(this.#get, preflight, optimistic, notify);
    }

    if (preflight.runtimeType === 'gateway' && !preflight.directMentionRoute) {
      return executeGatewayTurn(this.#get, preflight, optimistic, queueGate, notify);
    }

    return executeClientTurn(this.#get, preflight, optimistic, notify);
  };

  /**
   * Execute context compression for /compact command.
   *
   * @returns Whether the history was replaced by a summary.
   */
  executeCompression = async (
    context: Record<string, any>,
    parentOperationId: string,
    options?: ContextCompressionOptions,
  ): Promise<boolean> =>
    executeContextCompression({ ...options, context, parentOperationId }, this.#get);
}

export type ConversationLifecycleAction = Pick<
  ConversationLifecycleActionImpl,
  keyof ConversationLifecycleActionImpl
>;
