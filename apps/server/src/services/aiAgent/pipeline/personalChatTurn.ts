import { isHeterogeneousAgentModelId } from '@lobechat/const';
import { RequestTrigger } from '@lobechat/types';
import { TRPCError } from '@trpc/server';

import { isPersonalChatScope } from '@/const/personalChatApi';
import { PersonalChatApi } from '@/server/services/personalChatApi';

import type { TurnSetupDeps, TurnSetupInput } from './turnSetup';

export const resolvePersonalChatTurn = async (
  { db, userId, workspaceId }: Pick<TurnSetupDeps, 'db' | 'userId' | 'workspaceId'>,
  input: TurnSetupInput,
) => {
  const { appContext, agentConfig, personalChatContinuation, trigger } = input;
  if (
    personalChatContinuation === null ||
    (!personalChatContinuation && !appContext?.personalChatApi)
  )
    return null;
  if (
    !isPersonalChatScope(appContext?.scope) ||
    appContext?.agentSignal ||
    appContext?.groupId ||
    appContext?.isSubAgent ||
    appContext?.taskId ||
    workspaceId ||
    (trigger && trigger !== RequestTrigger.Chat) ||
    input.shareGate ||
    input.botContext ||
    input.botSender ||
    input.externalOrigin ||
    input.cronJobId ||
    input.operationTaskId ||
    input.webhookThread ||
    input.agentSender
  ) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Personal API is available only for personal chat.',
    });
  }
  if (personalChatContinuation) return personalChatContinuation;
  if (
    agentConfig.agencyConfig?.heterogeneousProvider ||
    (agentConfig.model && isHeterogeneousAgentModelId(agentConfig.model))
  )
    return null;
  return new PersonalChatApi(db, userId).resolveChat();
};
