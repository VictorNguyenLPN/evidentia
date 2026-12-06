'use client';

import { type FC, memo } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { useClearActiveTopicUnread } from '@/features/Conversation/hooks';
import { useTopicCommentDeepLink } from '@/features/TopicComment/useTopicCommentDeepLink';
import { useServerConfigStore } from '@/store/serverConfig';

import { useChatRouteSync } from './useChatRouteSync';

// sync outside state to useChatStore
interface ChatHydrationProps {
  getConversationPath?: (agentId: string) => string;
  getTopicPath?: (agentId: string, topicId: string) => string;
}

const ChatHydration: FC<ChatHydrationProps> = memo(({ getConversationPath, getTopicPath }) => {
  const params = useParams<{ aid?: string; topicId?: string }>();
  const legalDemo = useServerConfigStore((s) => s.featureFlags.isLegalDemo);
  const [searchParams] = useSearchParams();
  const routeTopicId = legalDemo ? (searchParams.get('topic') ?? undefined) : params.topicId;

  useClearActiveTopicUnread();
  useTopicCommentDeepLink(routeTopicId);
  useChatRouteSync({ getConversationPath, getTopicPath });

  return null;
});

export { ChatHydration };
