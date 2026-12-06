'use client';

import { memo } from 'react';
import { useSearchParams } from 'react-router';

import { useClearActiveTopicUnread } from '@/features/Conversation/hooks';
import { useTopicCommentDeepLink } from '@/features/TopicComment/useTopicCommentDeepLink';

import { useChatRouteSync } from './useChatRouteSync';

const ChatHydration = memo(() => {
  const [searchParams] = useSearchParams();
  const routeTopicId = searchParams.get('topic') ?? undefined;

  useClearActiveTopicUnread();
  useTopicCommentDeepLink(routeTopicId);
  useChatRouteSync();

  return null;
});

export { ChatHydration };
