import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import {
  ChatErrorType,
  RequestTrigger,
  type SendMessageParams,
  type UIChatMessage,
} from '@lobechat/types';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  type AnswerActionsOptions,
  LIKE_REACTION,
} from '@/features/Conversation/Messages/components/AnswerActions/context';
import {
  type ActionsBarConfig,
  type ConversationHooks,
  DEFAULT_MESSAGE_OPERATION_STATE,
  DEFAULT_OPERATION_STATE,
} from '@/features/Conversation/types';
import { requestWebSearchConsent } from '@/features/Conversation/webSearchConsent/request';
import { chatService } from '@/services/chat';
import { resolveAgentConfig } from '@/services/chat/mecha/agentConfigResolver';
import { contextEngineering } from '@/services/chat/mecha/contextEngineering';
import { ragService } from '@/services/rag';
import { useChatStore } from '@/store/chat';
import { getOptimisticMessageMedia } from '@/store/chat/slices/agentRun/actions/entries/conversationLifecycle/optimisticMessageMedia';
import { messageMapKey } from '@/store/chat/utils/messageMapKey';
import { useFileStore } from '@/store/file';
import { fileChatSelectors } from '@/store/file/selectors';
import { useUserStore } from '@/store/user';
import { getConfiguredChatLlm } from '@/store/user/slices/settings/selectors/systemAgent';
import { getPublicLawDialogue } from '@/utils/publicLawDialogue';

const copyActions = { bar: ['copy'], menu: ['copy'] };

export const temporaryActionsBar: ActionsBarConfig = {
  assistant: copyActions,
  assistantGroup: copyActions,
  user: copyActions,
};

export const useTemporaryChat = (agentId: string, active: boolean) => {
  const [messages, setMessages] = useState<UIChatMessage[]>([]);
  const [generatingId, setGeneratingId] = useState<string>();
  const currentRequest = useRef<AbortController | undefined>(undefined);
  const webSearchScope = useRef<string>(undefined);
  const transcript = useRef<UIChatMessage[]>([]);

  useLayoutEffect(() => {
    transcript.current = [];
    setMessages([]);
    setGeneratingId(undefined);
    if (!active) return;
    webSearchScope.current = `temporary:${crypto.randomUUID()}`;
    return () => {
      webSearchScope.current = undefined;
      currentRequest.current?.abort();
      currentRequest.current = undefined;
      const key = messageMapKey({ agentId, temporary: true });
      const store = useFileStore.getState();
      for (const file of fileChatSelectors.chatUploadFileList(key)(store)) {
        void store.removeChatUploadFile(key, file.id).catch(console.error);
      }
      store.clearChatContextSelections(key);
    };
  }, [active, agentId]);

  const generate = useCallback(
    async (user: UIChatMessage, params?: SendMessageParams, retryOf?: UIChatMessage) => {
      if (!active || currentRequest.current || params?.signal?.aborted) return;

      const controller = new AbortController();
      const signal = params?.signal
        ? AbortSignal.any([controller.signal, params.signal])
        : controller.signal;
      currentRequest.current = controller;
      const pending = useChatStore.getState().pendingNewTopicLlm;
      const { agentConfig } = resolveAgentConfig({ agentId, scope: 'main' });
      const model =
        (pending?.agentId === agentId && pending.model) ||
        getConfiguredChatLlm(useUserStore.getState())?.model ||
        agentConfig.model;
      const provider = MANAGED_PROVIDER_ID;
      const startedAt = Date.now();
      const assistant: UIChatMessage = {
        content: '',
        createdAt: retryOf?.createdAt ?? startedAt,
        id: retryOf?.id ?? crypto.randomUUID(),
        model,
        parentId: user.id,
        provider,
        role: 'assistant',
        updatedAt: Date.now(),
      };
      const history = retryOf
        ? [
            ...transcript.current.slice(
              0,
              transcript.current.findIndex(({ id }) => id === user.id),
            ),
            user,
          ]
        : [...transcript.current, user];
      const update = (patch: Partial<UIChatMessage>) => {
        if (currentRequest.current !== controller) return;
        Object.assign(assistant, patch);
        const reply = { ...assistant };
        const current = transcript.current;
        transcript.current = current.some(({ id }) => id === reply.id)
          ? current.map((message) => (message.id === reply.id ? reply : message))
          : [...current, reply];
        setMessages(transcript.current);
      };
      if (!retryOf) {
        transcript.current = history;
        setMessages(history);
      }
      setGeneratingId(assistant.id);
      params?.onMessageAccepted?.();

      let updated = false;
      try {
        const scope = webSearchScope.current;
        if (
          scope &&
          (!params?.files?.length || !!user.fileList?.length) &&
          !user.audioList?.length &&
          !user.imageList?.length &&
          !user.videoList?.length &&
          !user.metadata?.contextSelections?.some(({ source }) => source !== 'text') &&
          !user.metadata?.pageSelections?.length
        ) {
          const receipt = await requestWebSearchConsent({
            attachments: user,
            agentId,
            messageId: user.id,
            question: user.content,
            scope,
            signal,
          });
          if (receipt) user.metadata = { ...user.metadata, webSearchReceipt: receipt };
        }
        signal.throwIfAborted();
        update({});
        updated = true;
        const documents = user.fileList?.length
          ? await ragService.getFileContents(
              user.fileList.map(({ id }) => id),
              signal,
            )
          : [];
        if (user.fileList?.length) {
          const contents = new Map(documents.map(({ fileId, content }) => [fileId, content]));
          user.fileList = user.fileList.map((file) => ({
            ...file,
            content: contents.get(file.id) ?? undefined,
          }));
        }
        const prepared = await contextEngineering({
          agentId,
          enableAgentMode: false,
          messages: history.filter(
            ({ error, role, content }) => !error && (role !== 'assistant' || content),
          ),
          model,
          provider,
          systemRole: agentConfig.systemRole,
        });
        signal.throwIfAborted();
        await chatService.getChatCompletion(
          { messages: prepared, model, provider },
          {
            agentId,
            metadata: { trigger: RequestTrigger.Chat },
            onErrorHandle: (error) => update({ error }),
            onFinish: async (content, { grounding, reasoning }) =>
              update({
                content,
                reasoning: reasoning ?? assistant.reasoning,
                search: grounding ?? assistant.search,
              }),
            onMessageHandle: (chunk) => {
              if (chunk.type === 'text') update({ content: assistant.content + chunk.text });
              if (chunk.type === 'content_part' && chunk.partType === 'text')
                update({ content: assistant.content + chunk.content });
              if (chunk.type === 'reasoning')
                update({
                  reasoning: { content: (assistant.reasoning?.content ?? '') + chunk.text },
                });
              if (chunk.type === 'reasoning_part' && chunk.partType === 'text')
                update({
                  reasoning: { content: (assistant.reasoning?.content ?? '') + chunk.content },
                });
              if (chunk.type === 'grounding') update({ search: chunk.grounding });
            },
            publicLawDialogue: getPublicLawDialogue(history),
            signal,
            temporaryWebSearchScope: scope,
          },
        );
      } catch (error) {
        if (!signal.aborted)
          update({
            error: {
              message: error instanceof Error ? error.message : String(error),
              type: ChatErrorType.InternalServerError,
            },
          });
      } finally {
        if (currentRequest.current === controller) {
          const updatedAt = Date.now();
          if (retryOf && signal.aborted) {
            transcript.current = transcript.current.map((message) =>
              message.id === retryOf.id ? retryOf : message,
            );
            setMessages(transcript.current);
          } else if (updated || !signal.aborted) {
            update({
              metadata: {
                ...assistant.metadata,
                processingDuration: updatedAt - startedAt,
              },
              updatedAt,
            });
          }
          currentRequest.current = undefined;
          setGeneratingId(undefined);
        }
      }
    },
    [active, agentId],
  );

  const sendMessage = async (params: SendMessageParams) =>
    generate(
      {
        ...getOptimisticMessageMedia(params.files),
        content: params.message,
        createdAt: Date.now(),
        editorData: params.editorData,
        id: params.optimisticUserMessageId ?? crypto.randomUUID(),
        metadata: {
          contextSelections: params.contextSelections,
          pageSelections: params.pageSelections,
        },
        role: 'user',
        updatedAt: Date.now(),
      },
      params,
    );

  const answerActions = useMemo<AnswerActionsOptions>(
    () => ({
      retry: async (answerId) => {
        const answer = transcript.current.find(({ id }) => id === answerId);
        const user = transcript.current.find(
          ({ id, role }) => id === answer?.parentId && role === 'user',
        );
        if (user && answer) await generate({ ...user }, undefined, answer);
      },
      setLiked: (answerId, userId, liked) => {
        transcript.current = transcript.current.map((message) =>
          message.id === answerId
            ? {
                ...message,
                metadata: {
                  ...message.metadata,
                  reactions: liked ? [{ count: 1, emoji: LIKE_REACTION, users: [userId] }] : [],
                },
              }
            : message,
        );
        setMessages(transcript.current);
      },
    }),
    [generate],
  );

  const hooks: ConversationHooks = {
    onGenerationStop: () => currentRequest.current?.abort(),
    sendMessage,
  };
  const generatingMessage = generatingId
    ? messages.find(({ id }) => id === generatingId)
    : undefined;

  return {
    answerActions,
    hooks,
    messages,
    operationState: {
      ...DEFAULT_OPERATION_STATE,
      getMessageOperationState: (id: string) =>
        id === generatingId
          ? {
              ...DEFAULT_MESSAGE_OPERATION_STATE,
              isGenerating: true,
              isInReasoning: !!generatingMessage?.reasoning?.content && !generatingMessage.content,
              isProcessing: true,
            }
          : DEFAULT_MESSAGE_OPERATION_STATE,
      isAIGenerating: Boolean(generatingId),
      isInputLoading: Boolean(generatingId),
      isInputVisiblyLoading: Boolean(generatingId),
    },
  };
};
