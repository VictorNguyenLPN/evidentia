import { isDesktop } from '@lobechat/const';
import { type ConversationContext, type MessageMetadata, RequestTrigger } from '@lobechat/types';

import { getActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { isPersonalChatScope, personalChatModelPin } from '@/const/personalChatApi';
import { personalChatApiService } from '@/services/personalChatApi';

type ChatModel = { model: string; provider: string };

export const resolveClientChatModel = async (
  {
    context,
    initialState,
    isSubAgent,
    metadata,
    modelOverride,
  }: {
    context: ConversationContext;
    initialState?: { modelRuntimeConfig?: { model?: string; provider?: string } };
    isSubAgent?: boolean;
    metadata?: Pick<MessageMetadata, 'trigger'>;
    modelOverride?: ChatModel;
  },
  signal?: AbortSignal,
) => {
  if (modelOverride) return modelOverride;
  if (initialState) return personalChatModelPin(initialState.modelRuntimeConfig) ?? undefined;
  if (
    isDesktop ||
    getActiveWorkspaceId() ||
    isSubAgent ||
    context.isSubAgent ||
    context.agentShareId ||
    context.viewedTask ||
    context.groupId ||
    !isPersonalChatScope(context.scope) ||
    (metadata?.trigger && metadata.trigger !== RequestTrigger.Chat)
  )
    return;
  return (await personalChatApiService.resolveChat(signal)) ?? undefined;
};
