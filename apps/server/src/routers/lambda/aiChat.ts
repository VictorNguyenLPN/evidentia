import { randomUUID } from 'node:crypto';

import { TRACING_SCENARIOS } from '@lobechat/const';
import type { DecisionPayload, DecisionQuestions } from '@lobechat/model-runtime';
import { getErrorCodeSpec, StructuredOutputError } from '@lobechat/model-runtime';
import type { SendMessageServerResponse } from '@lobechat/types';
import {
  AiSendMessageServerSchema,
  DecisionOutputSchema,
  RequestTrigger,
  StructureOutputSchema,
} from '@lobechat/types';
import { createTimingHelpers, createTimingRequestId } from '@lobechat/utils';
import { pickNonEmptyString, toRecord } from '@lobechat/utils/object';
import { TRPCError } from '@trpc/server';
import { getStatusKeyFromCode } from '@trpc/server/unstable-core-do-not-import';
import debug from 'debug';
import { z } from 'zod';

import { withScopedPermission } from '@/business/server/trpc-middlewares/rbacPermission';
import { wsCompatProcedure } from '@/business/server/trpc-middlewares/workspaceAuth';
import { LOADING_FLAT } from '@/const/message';
import { AgentModel } from '@/database/models/agent';
import { router } from '@/libs/trpc/lambda';
import { serverDatabase } from '@/libs/trpc/lambda/middleware';
import { markSilentTRPCErrorLog } from '@/libs/trpc/utils/errorLogger';
import { assertCanUseConversationTargets } from '@/server/routers/lambda/_helpers/conversationResourceGuard';
import { resolveContext } from '@/server/routers/lambda/_helpers/resolveContext';
import { toRuntimeErrorCause } from '@/server/routers/lambda/_helpers/runtimeErrorCause';
import { resolveAgentReference } from '@/server/services/agent/resolveReference';
import { AiChatService } from '@/server/services/aiChat';
import { persistChatTurn } from '@/server/services/aiChat/persistChatTurn';
import { AiGenerationService } from '@/server/services/aiGeneration';
import { FileService } from '@/server/services/file';
import { archiveToolResultIfNeeded } from '@/server/services/toolExecution/archiveToolResult';

const log = debug('lobe-lambda-router:ai-chat');

const { logTiming, runTimedStage } = createTimingHelpers('lobe-server:chat:lobehub:timing');
type TRPCErrorCode = ConstructorParameters<typeof TRPCError>[0]['code'];
type TRPCStatusCode = Parameters<typeof getStatusKeyFromCode>[0];

const getRuntimeErrorType = (error: unknown): number | string | undefined => {
  if (!error || typeof error !== 'object') return;

  const errorType = (error as { errorType?: unknown }).errorType;
  return typeof errorType === 'number' || typeof errorType === 'string' ? errorType : undefined;
};

const getTRPCErrorCodeFromStatus = (status: number): TRPCErrorCode => {
  const code = getStatusKeyFromCode(status as TRPCStatusCode) as TRPCErrorCode;
  if (code !== 'INTERNAL_SERVER_ERROR') return code;

  return status >= 400 && status < 500 ? 'BAD_REQUEST' : 'INTERNAL_SERVER_ERROR';
};

const getRuntimeErrorMessage = (error: unknown): string | undefined => {
  const errorRecord = toRecord(error);
  if (!errorRecord) return;

  return (
    pickNonEmptyString(errorRecord.message) ??
    pickNonEmptyString(toRecord(errorRecord.error)?.message) ??
    pickNonEmptyString(errorRecord.errorMessage)
  );
};

const createRuntimeTRPCError = (
  error: unknown,
  options?: { silentHandlerLog?: boolean },
): TRPCError | undefined => {
  const errorType = getRuntimeErrorType(error);
  const runtimeStatus =
    typeof errorType === 'number'
      ? errorType >= 400 && errorType <= 599
        ? errorType
        : undefined
      : getErrorCodeSpec(errorType)?.httpStatus;
  if (runtimeStatus) {
    if (options?.silentHandlerLog && runtimeStatus < 500) markSilentTRPCErrorLog(error);

    return new TRPCError({
      cause: toRuntimeErrorCause(error),
      code: getTRPCErrorCodeFromStatus(runtimeStatus),
      message:
        typeof errorType === 'string'
          ? errorType
          : (getRuntimeErrorMessage(error) ?? `Request failed (${runtimeStatus})`),
    });
  }

  // Raw provider SDK errors (OpenAI/Anthropic APIError) carry an HTTP status
  // but no errorType — the generateObject path rethrows upstream errors
  // verbatim. Without this mapping, tRPC classifies them as
  // INTERNAL_SERVER_ERROR, so a user-channel 4xx (e.g. a BYOK provider
  // rejecting the request) pollutes server 500 monitoring.
  const status = (error as { status?: unknown } | undefined)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    if (options?.silentHandlerLog) markSilentTRPCErrorLog(error);

    return new TRPCError({
      cause: error,
      code: getTRPCErrorCodeFromStatus(status),
      message: error instanceof Error ? error.message : `Provider error (${status})`,
    });
  }

  return undefined;
};

const aiChatProcedure = wsCompatProcedure.use(serverDatabase).use(async (opts) => {
  const { ctx } = opts;
  const wsId = ctx.workspaceId ?? undefined;

  return opts.next({
    ctx: {
      aiChatService: new AiChatService(ctx.serverDB, ctx.userId, wsId, {
        workTypeOptIn: ctx.workTypeOptIn,
      }),
      aiGenerationService: new AiGenerationService(ctx.serverDB, ctx.userId, wsId),
      fileService: new FileService(ctx.serverDB, ctx.userId, wsId),
    },
  });
});

const aiChatWriteProcedure = aiChatProcedure.use(withScopedPermission('message:create'));

export const aiChatRouter = router({
  /**
   * Asks a decision model (e.g. `lobehub/jev-1.14.0`) typed questions about one state and returns
   * its answers with probabilities: `lh generate decide`. The same `runtime.decide` call bot wake
   * and channel routing make, so a prompt can be replayed on the model production uses.
   */
  decide: aiChatWriteProcedure.input(DecisionOutputSchema).mutation(async ({ input, ctx }) => {
    log('decide called with provider: %s, model: %s', input.provider, input.model);

    const tracingId = input.tracing?.tracingId ?? randomUUID();

    try {
      const data = await ctx.aiGenerationService.decide(
        {
          model: input.model,
          provider: input.provider,
          // Validated by `DecisionOutputSchema`, which mirrors the runtime's decision types.
          questions: input.questions as DecisionQuestions,
          state: input.state as DecisionPayload['state'],
        },
        {
          metadata: {
            trigger: RequestTrigger.Chat,
            ...input.metadata,
            userAgent: ctx.userAgent,
          },
          tracing: { ...input.tracing, tracingId },
        },
      );

      return { data, tracingId };
    } catch (error) {
      const runtimeTRPCError = createRuntimeTRPCError(error);
      if (runtimeTRPCError) throw runtimeTRPCError;

      throw error;
    }
  }),

  outputJSON: aiChatWriteProcedure.input(StructureOutputSchema).mutation(async ({ input, ctx }) => {
    log('outputJSON called with provider: %s, model: %s', input.provider, input.model);
    log('messages count: %d', input.messages.length);
    log('schema: %O', input.schema);

    // Pre-allocate the tracing row id so we can return it to the client even
    // though the actual `service.record()` call happens after the response has
    // been sent. Honour the caller-supplied id when
    // one was passed via `tracing.tracingId` — the schema already validates
    // it as UUID, so a malformed value never reaches here.
    const tracingId = input.tracing?.tracingId ?? randomUUID();

    // Always stamp a trigger on metadata so cross-cutting hooks (timing,
    // routing) and the tracing registry have a fallback when the caller
    // forgets to set one. `tracing` carries the structured tracing config
    // (scenario / promptVersion / schemaName / inputHint / ...).
    let data: unknown;
    try {
      data = await ctx.aiGenerationService.generateObject(
        {
          messages: input.messages,
          model: input.model,
          provider: input.provider,
          schema: input.schema,
          tools: input.tools,
        },
        {
          metadata: {
            trigger: RequestTrigger.Chat,
            ...input.metadata,
            // Preserve extensible metadata while using the originating request's UA.
            userAgent: ctx.userAgent,
          },
          tracing: { ...input.tracing, tracingId },
        },
      );
    } catch (error) {
      // Schema mode used to resolve unparsable model text (e.g. plain prose) as `undefined`.
      // Keep that as "no result" so best-effort callers such as input completion stay silent;
      // provider, auth and budget failures still map below. Tool mode keeps throwing.
      if (error instanceof StructuredOutputError && !input.tools) {
        log('outputJSON got unparsable structured output: %s', error.message);
        return { data: undefined, tracingId };
      }

      const runtimeTRPCError = createRuntimeTRPCError(error, {
        silentHandlerLog: input.tracing?.scenario === TRACING_SCENARIOS.InputCompletion,
      });
      if (runtimeTRPCError) throw runtimeTRPCError;

      throw error;
    }

    log('generateObject completed, result: %O', data);
    return { data, tracingId };
  }),

  sendMessageInServer: aiChatWriteProcedure
    .input(AiSendMessageServerSchema)
    .mutation(async ({ input: rawInput, ctx }) => {
      const context = await resolveContext(
        rawInput,
        ctx.serverDB,
        ctx.userId,
        ctx.workspaceId ?? undefined,
      );
      await assertCanUseConversationTargets(
        { db: ctx.serverDB, userId: ctx.userId, workspaceId: ctx.workspaceId },
        [context],
      );
      const replyId = rawInput.newAssistantMessage.agentId;
      const replyAgentId =
        replyId && (replyId.startsWith('ssn_') || replyId === 'inbox')
          ? (
              await resolveAgentReference(
                replyId,
                ctx.serverDB,
                ctx.userId,
                ctx.workspaceId ?? undefined,
              )
            ).agentId
          : replyId;
      const inbox = await resolveAgentReference(
        'inbox',
        ctx.serverDB,
        ctx.userId,
        ctx.workspaceId ?? undefined,
      );
      if (
        context.groupId ||
        (context.agentId && context.agentId !== inbox.agentId) ||
        (replyAgentId && replyAgentId !== inbox.agentId)
      ) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Only Evid AI can run in Evidentia.' });
      }
      const input = {
        ...rawInput,
        agentId: inbox.agentId,
        sessionId: context.sessionId ?? undefined,
      };
      const timingContext =
        input.newAssistantMessage.provider === 'lobehub'
          ? { requestId: createTimingRequestId(), startedAt: Date.now() }
          : undefined;
      logTiming(timingContext, 'lambda.aiChat.sendMessageInServer:start', {
        hasNewThread: !!input.newThread,
        hasNewTopic: !!input.newTopic,
        hasSessionId: !!input.sessionId,
        hasTopicId: !!input.topicId,
        preloadCount: input.preloadMessages?.length ?? 0,
      });
      log('sendMessageInServer called for agentId: %s', input.agentId);
      log(
        'topicId: %s, newTopic: %O, newThread: %O',
        input.topicId,
        input.newTopic,
        input.newThread,
      );
      const turn = await persistChatTurn(
        ctx.serverDB,
        ctx.userId,
        ctx.workspaceId ?? undefined,
        input,
        replyAgentId,
        timingContext,
      );
      const {
        assistantMessage,
        createdThreadId,
        isCreateNewTopic,
        threadId,
        topicId,
        userMessage,
      } = turn;
      const replayed = 'replayed' in turn;

      const agentTouch =
        isCreateNewTopic && !replayed
          ? runTimedStage(timingContext, 'lambda.aiChat.agent.touchUpdatedAt', async () => {
              await new AgentModel(
                ctx.serverDB,
                ctx.userId,
                ctx.workspaceId ?? undefined,
              ).touchUpdatedAt(input.agentId);
            }).catch((error) => console.error('[aiChat] Failed to touch agent updatedAt:', error))
          : undefined;

      // retrieve latest messages and topic with
      log('retrieving messages and topics');
      const { messages, topics } = await runTimedStage(
        timingContext,
        'lambda.aiChat.messagesAndTopics.query',
        () =>
          ctx.aiChatService.getMessagesAndTopics({
            agentId: input.agentId,
            groupId: input.groupId,
            includeTopic: isCreateNewTopic,
            sessionId: input.sessionId,
            threadId,
            topicFilter: input.topicFilter,
            topicId,
            topicPageSize: input.topicPageSize,
            ...(timingContext
              ? {
                  timingRequestId: timingContext.requestId,
                  timingStartedAt: timingContext.startedAt,
                }
              : {}),
          }),
        { includeTopic: isCreateNewTopic },
      );
      await agentTouch;

      log('retrieved %d messages, %d topics', messages.length, topics?.items?.length ?? 0);
      logTiming(timingContext, 'lambda.aiChat.sendMessageInServer:done', {
        isCreateNewTopic,
        messageCount: messages.length,
        topicCount: topics?.items?.length ?? 0,
      });

      return {
        assistantMessageId: assistantMessage.id,
        createdThreadId,
        ...(replayed && assistantMessage.content && assistantMessage.content !== LOADING_FLAT
          ? { assistantAlreadyGenerated: true }
          : {}),
        isCreateNewTopic,
        messages,
        topicId,
        topics,
        userMessageId: userMessage.id,
      } as SendMessageServerResponse;
    }),

  archiveToolResult: aiChatProcedure
    .input(
      z.object({
        agentId: z.string().nullish(),
        content: z.string(),
        identifier: z.string().optional(),
        limit: z.number().optional(),
        toolCallId: z.string(),
        topicId: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return archiveToolResultIfNeeded({
        ...input,
        serverDB: ctx.serverDB,
        userId: ctx.userId,
        workspaceId: ctx.workspaceId ?? undefined,
      });
    }),
});
