import { TRACING_SCENARIOS } from '@lobechat/const';
import {
  chainSummaryTitle,
  TOPIC_TITLE_JSON_SCHEMA,
  TOPIC_TITLE_PROMPT_VERSION,
} from '@lobechat/prompts';
import { RequestTrigger, type UIChatMessage } from '@lobechat/types';

import { LOADING_FLAT } from '@/const/message';
import { aiChatService } from '@/services/aiChat';
import { messageService } from '@/services/message';
import { topicService } from '@/services/topic';
import { type ChatStore } from '@/store/chat';
import {
  isAudioOnlyFirstUserMessage,
  normalizeTopicTitleMessages,
} from '@/store/chat/utils/topicTitle';
import { useUserStore } from '@/store/user';
import { systemAgentSelectors, userGeneralSettingsSelectors } from '@/store/user/selectors';

import { topicSelectors } from '../selectors';

export const summaryTopicTitleImpl = async (
  get: () => ChatStore,
  summarizingTopicTitleIds: Set<string>,
  topicId: string,
  messages: UIChatMessage[],
): Promise<void> => {
  if (userGeneralSettingsSelectors.chatUsageMode(useUserStore.getState()) === 'economy') return;
  const { internal_updateTopicTitleInSummary } = get();
  const topic =
    topicSelectors.getTopicById(topicId)(get()) ?? (await topicService.getTopicDetail(topicId));
  if (!topic) return;

  const messagesForTitle = normalizeTopicTitleMessages(messages);

  const hasTextContent = messagesForTitle.some((message) => {
    const content = message.content?.trim();
    return !!content && !(message.role === 'assistant' && content === LOADING_FLAT);
  });
  if (!hasTextContent && isAudioOnlyFirstUserMessage(messagesForTitle)) return;
  if (summarizingTopicTitleIds.has(topicId)) return;

  summarizingTopicTitleIds.add(topicId);

  const shouldShowPlaceholder = !topic.title || topic.title === LOADING_FLAT;

  if (shouldShowPlaceholder) internal_updateTopicTitleInSummary(topicId, LOADING_FLAT);

  const restorePreviousTitle = () => {
    if (shouldShowPlaceholder) internal_updateTopicTitleInSummary(topicId, topic.title);
  };

  const { model, provider } = systemAgentSelectors.topic(useUserStore.getState());

  try {
    const { data } = await aiChatService.generateJSON(
      {
        ...chainSummaryTitle(
          messagesForTitle,
          userGeneralSettingsSelectors.currentResponseLanguage(useUserStore.getState()),
        ),
        metadata: { topicId, trigger: RequestTrigger.TopicTitle },
        model,
        provider,
        schema: TOPIC_TITLE_JSON_SCHEMA,
        tracing: {
          promptVersion: TOPIC_TITLE_PROMPT_VERSION,
          scenario: TRACING_SCENARIOS.TopicTitle,
          schemaName: TOPIC_TITLE_JSON_SCHEMA.name,
          topicId,
        },
      },
      new AbortController(),
    );

    const title = (data as { title?: string } | undefined)?.title?.trim();
    if (!title) return restorePreviousTitle();

    await get().internal_updateTopic(topicId, { title });
  } catch (error) {
    console.error('[summaryTopicTitle] failed to generate a title:', error);
    restorePreviousTitle();
  } finally {
    summarizingTopicTitleIds.delete(topicId);
  }
};

export const autoRenameTopicTitleImpl = async (
  get: () => ChatStore,
  id: string,
  topicAgentId?: string,
): Promise<void> => {
  if (userGeneralSettingsSelectors.chatUsageMode(useUserStore.getState()) === 'economy') return;
  const { activeAgentId, summaryTopicTitle } = get();
  const agentId = topicAgentId ?? activeAgentId;

  const messages = await messageService.getMessages({ agentId, topicId: id });

  await summaryTopicTitle(id, messages);
};
