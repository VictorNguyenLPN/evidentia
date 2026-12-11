import type { ConversationContext } from '@lobechat/types';

import { getEffectiveAgentModePreference } from '@/features/ChatInput/hooks/effectiveAgentModePreference';
import {
  getVoiceMessageCapability,
  useVoiceMessageCapability,
} from '@/features/ChatInput/VoiceMessage/useVoiceMessageCapability';
import {
  getEffectiveConversationModelConfig,
  useEffectiveConversationModelConfig,
} from '@/features/Conversation/store/utils/effectiveModel';
import { getAgentStoreState, useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';
import { getUserStoreState, useUserStore } from '@/store/user';
import { userGeneralSettingsSelectors } from '@/store/user/selectors';

export const isVoiceMessageTranscribed = (context: ConversationContext) =>
  agentByIdSelectors.isAgentHeterogeneousById(context.agentId)(getAgentStoreState());

export const canSendVoiceMessage = (context: ConversationContext) => {
  const userState = getUserStoreState();
  if (!userGeneralSettingsSelectors.enableVoiceMessage(userState)) return false;

  if (isVoiceMessageTranscribed(context)) return false;

  const { model, provider } = getEffectiveConversationModelConfig(context);
  const enableAgentMode = getEffectiveAgentModePreference(context.agentId);

  return getVoiceMessageCapability({ enableAgentMode, model, provider });
};

export const useCanSendVoiceMessage = (context: ConversationContext) => {
  const enableVoiceMessage = useUserStore(userGeneralSettingsSelectors.enableVoiceMessage);
  const { model, provider } = useEffectiveConversationModelConfig(context);
  const isTranscribed = useAgentStore(agentByIdSelectors.isAgentHeterogeneousById(context.agentId));
  const canSendRawAudio = useVoiceMessageCapability(model, provider, context.agentId);

  if (!enableVoiceMessage) return false;

  return !isTranscribed && canSendRawAudio;
};
