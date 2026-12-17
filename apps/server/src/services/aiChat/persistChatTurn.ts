import type { AiSendMessageServerSchema, CreateMessageParams } from '@lobechat/types';
import { createTimingHelpers, type TimingContext } from '@lobechat/utils';
import { TRPCError } from '@trpc/server';
import debug from 'debug';
import type { z } from 'zod';

import { LOADING_FLAT } from '@/const/message';
import { MessageModel } from '@/database/models/message';
import { ProjectModel } from '@/database/models/project';
import { ThreadModel } from '@/database/models/thread';
import { TopicRepository } from '@/database/repositories/topic';
import type { LobeChatDatabase } from '@/database/types';
import { unwrapPgError } from '@/server/modules/AgentRuntime/pgError';

const log = debug('lobe-lambda-router:ai-chat');
const { createPrefixedTimingContext, runTimedStage } = createTimingHelpers(
  'lobe-server:chat:lobehub:timing',
);

type TurnInput = z.output<typeof AiSendMessageServerSchema> & { agentId: string };

const writeTurn = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId: string | undefined,
  input: TurnInput,
  replyAgentId?: string,
  timingContext?: TimingContext,
) => {
  const topicRepo = new TopicRepository(db, userId, workspaceId);
  const threadModel = new ThreadModel(db, userId, workspaceId);
  const messageModel = new MessageModel(db, userId, workspaceId);
  const sessionId = input.sessionId;

  let topicId = input.topicId!;
  let threadId = input.threadId;
  let createdThreadId: string | undefined;

  let isCreateNewTopic = false;

  // create topic if there should be a new topic
  if (input.newTopic) {
    log('creating new topic with title: %s', input.newTopic.title);
    const { projectId } = input.newTopic;
    if (projectId && !(await new ProjectModel(db, userId, workspaceId).findById(projectId)))
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Project not found' });
    const topicItem = await runTimedStage(
      timingContext,
      'lambda.aiChat.topic.create',
      () => {
        const payload = {
          agentId: input.agentId,
          groupId: input.groupId,
          messages: input.newTopic!.topicMessageIds,
          metadata: input.newTopic!.metadata,
          model: input.newTopic!.model,
          projectId,
          provider: input.newTopic!.provider,
          sessionId,
          title: input.newTopic!.title,
          trigger: input.newTopic!.trigger,
        };
        const modelTiming = createPrefixedTimingContext(
          timingContext,
          'lambda.aiChat.topic.create',
        );
        // `newTopic.id` is the id the client already rendered this
        // conversation under; honour it so the topic never changes id
        // mid-flight. Absent (older client) → the model mints one.
        return modelTiming
          ? topicRepo.create(payload, input.newTopic!.id, modelTiming)
          : topicRepo.create(payload, input.newTopic!.id);
      },
      {
        messageCount: input.newTopic.topicMessageIds?.length ?? 0,
        trigger: input.newTopic.trigger,
      },
    );
    topicId = topicItem.id;
    isCreateNewTopic = true;
    log('new topic created with id: %s', topicId);
  }

  // create thread if there should be a new thread
  if (input.newThread) {
    log(
      'creating new thread with sourceMessageId: %s, type: %s',
      input.newThread.sourceMessageId,
      input.newThread.type,
    );
    const threadItem = await runTimedStage(
      timingContext,
      'lambda.aiChat.thread.create',
      () =>
        threadModel.create({
          parentThreadId: input.newThread!.parentThreadId,
          sourceMessageId: input.newThread!.sourceMessageId,
          title: input.newThread!.title,
          topicId,
          type: input.newThread!.type,
        }),
      { threadType: input.newThread.type },
    );
    if (threadItem) {
      threadId = threadItem.id;
      createdThreadId = threadItem.id;
      log('new thread created with id: %s', threadId);
    }
  }

  let parentId = input.newUserMessage.parentId;

  // Server-authoritative parent resolution (concurrent-append race fix).
  //
  // The client derives parentId from a local snapshot of the conversation
  // tail, but that tail can advance server-side without the client knowing
  // — e.g. another assistant turn is persisted while the user is composing
  // or right as they hit send. Trusting the client's stale parentId forks
  // the new user turn off an earlier node instead of the real head, which
  // splits the conversation.
  //
  // For a plain append to an existing topic we re-read the spine head from
  // the DB so the message attaches after the latest assistant turn. Note we
  // anchor on the spine head (latest non-tool, non-signal message), NOT the
  // raw latest row: tool results are inline children of their assistant
  // turn, so a new user turn parents off the assistant, never a tool result.
  // A brand-new topic (no prior messages) or a brand-new thread (must anchor
  // on its explicit branch point / sourceMessageId) keep the client parentId.
  //
  // Fall back to the client parentId when the spine head is absent (no spine
  // message yet), so we never orphan the turn by overwriting it to undefined.
  if (topicId && !input.newTopic && !input.newThread) {
    const resolvedParentId = await runTimedStage(
      timingContext,
      'lambda.aiChat.resolveParentId',
      () => messageModel.getLatestSpineMessageId({ threadId, topicId }),
      { hasThreadId: !!threadId },
    );
    if (!parentId) {
      parentId = resolvedParentId;
    } else if (resolvedParentId && resolvedParentId !== parentId) {
      // Advance a stale client tail only when the server head is on the
      // SAME branch. A historical taskCallback fork may contain a newer
      // assistant row on a sibling branch; blindly taking the newest row
      // attaches the user's next turn there and the UI drops it after
      // branch reconciliation.
      const advancesClientBranch = await runTimedStage(
        timingContext,
        'lambda.aiChat.validateResolvedParentBranch',
        () =>
          messageModel.isMessageDescendantOf({
            ancestorId: parentId!,
            descendantId: resolvedParentId,
            topicId,
          }),
        { hasThreadId: !!threadId },
      );
      if (advancesClientBranch) parentId = resolvedParentId;
    }
  }

  if (input.preloadMessages?.length) {
    log('creating %d preload messages before user message', input.preloadMessages.length);

    parentId = await runTimedStage(
      timingContext,
      'lambda.aiChat.preloadMessages.create',
      async () => {
        let latestParentId = parentId;
        for (const preloadMessage of input.preloadMessages!) {
          const payload = {
            agentId: input.agentId,
            content: preloadMessage.content,
            groupId: input.groupId,
            metadata: preloadMessage.metadata,
            parentId: latestParentId,
            plugin: preloadMessage.plugin as CreateMessageParams['plugin'],
            role: preloadMessage.role,
            sessionId,
            threadId,
            tool_call_id: preloadMessage.tool_call_id,
            tools: preloadMessage.tools as CreateMessageParams['tools'],
            topicId,
          };
          const modelTiming = createPrefixedTimingContext(
            timingContext,
            'lambda.aiChat.preloadMessages.create',
          );
          const preloadItem = await (modelTiming
            ? messageModel.create(payload, undefined, modelTiming)
            : messageModel.create(payload));

          latestParentId = preloadItem.id;
        }
        return latestParentId;
      },
      { count: input.preloadMessages.length },
    );
  }

  // create user message
  log('creating user message with content length: %d', input.newUserMessage.content.length);

  // Build user message metadata with attached context selections if present.
  const userMessageMetadata =
    input.newUserMessage.metadata ||
    input.newUserMessage.contextSelections?.length ||
    input.newUserMessage.pageSelections?.length
      ? {
          ...input.newUserMessage.metadata,
          ...(input.newUserMessage.contextSelections?.length
            ? { contextSelections: input.newUserMessage.contextSelections }
            : undefined),
          ...(input.newUserMessage.pageSelections?.length
            ? { pageSelections: input.newUserMessage.pageSelections }
            : undefined),
        }
      : undefined;

  const { assistantMessage, userMessage } = await runTimedStage(
    timingContext,
    'lambda.aiChat.messages.createUserAndAssistant',
    () => {
      const userMessage = {
        agentId: input.agentId,
        content: input.newUserMessage.content,
        editorData: input.newUserMessage.editorData,
        files: input.newUserMessage.files,
        groupId: input.groupId,
        metadata: userMessageMetadata,
        parentId,
        role: 'user',
        sessionId,
        threadId,
        topicId,
      } satisfies CreateMessageParams;
      const assistantMessage = {
        agentId: replyAgentId ?? input.agentId,
        content: LOADING_FLAT,
        groupId: input.groupId,
        metadata: input.newAssistantMessage.metadata,
        model: input.newAssistantMessage.model,
        provider: input.newAssistantMessage.provider,
        role: 'assistant',
        sessionId,
        threadId,
        topicId,
      } satisfies CreateMessageParams;
      const modelTiming = createPrefixedTimingContext(
        timingContext,
        'lambda.aiChat.messages.createUserAndAssistant',
      );
      return messageModel.createUserAndAssistantMessages(
        { assistantMessage, userMessage },
        {
          // Ids the client already rendered the pair under. Omitted by an
          // older client, in which case the model mints them as before.
          ids: {
            assistantMessageId: input.newAssistantMessage.id,
            userMessageId: input.newUserMessage.id,
          },
          ...(modelTiming ? { timing: modelTiming } : {}),
        },
      );
    },
    {
      contentLength: input.newUserMessage.content.length,
      fileCount: input.newUserMessage.files?.length ?? 0,
      model: input.newAssistantMessage.model,
      provider: input.newAssistantMessage.provider,
    },
  );
  return { assistantMessage, createdThreadId, isCreateNewTopic, threadId, topicId, userMessage };
};

export const persistChatTurn = async (
  db: LobeChatDatabase,
  userId: string,
  workspaceId: string | undefined,
  input: TurnInput,
  replyAgentId?: string,
  timingContext?: TimingContext,
) => {
  const write = (connection: LobeChatDatabase) =>
    writeTurn(connection, userId, workspaceId, input, replyAgentId, timingContext);
  try {
    if (input.newTopic || input.newThread || input.preloadMessages?.length)
      return await db.transaction((tx) => write(tx as unknown as LobeChatDatabase));

    return await write(db);
  } catch (error) {
    if (unwrapPgError(error)?.code !== '23505') throw error;

    // A retry of the committed first send can arrive after its HTTP response was lost.
    const topicId = input.newTopic?.id;
    const userMessageId = input.newUserMessage.id;
    const assistantMessageId = input.newAssistantMessage.id;
    if (topicId && userMessageId && assistantMessageId) {
      const model = new MessageModel(db, userId, workspaceId);
      const [userMessage, assistantMessage] = await Promise.all([
        model.findById(userMessageId),
        model.findById(assistantMessageId),
      ]);
      if (
        userMessage?.userId === userId &&
        userMessage.role === 'user' &&
        userMessage.topicId === topicId &&
        userMessage.agentId === input.agentId &&
        userMessage.content === input.newUserMessage.content &&
        assistantMessage?.userId === userId &&
        assistantMessage.role === 'assistant' &&
        assistantMessage.topicId === topicId &&
        assistantMessage.agentId === (replyAgentId ?? input.agentId) &&
        assistantMessage.parentId === userMessageId &&
        assistantMessage.threadId === userMessage.threadId
      ) {
        return {
          assistantMessage,
          createdThreadId: input.newThread ? (userMessage.threadId ?? undefined) : undefined,
          isCreateNewTopic: true,
          replayed: true as const,
          threadId: userMessage.threadId ?? undefined,
          topicId,
          userMessage,
        };
      }
    }
    throw new TRPCError({ code: 'CONFLICT', message: 'This message has already been created.' });
  }
};
