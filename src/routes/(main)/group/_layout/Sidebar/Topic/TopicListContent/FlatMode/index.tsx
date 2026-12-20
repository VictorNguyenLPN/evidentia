'use client';

import { Flexbox } from '@lobehub/ui';
import isEqual from 'fast-deep-equal';
import React, { memo, useMemo } from 'react';

import { SidebarMoreChats } from '@/features/AgentSidebar/Topic/SidebarMoreChats';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';
import { useUserStore } from '@/store/user';
import { preferenceSelectors } from '@/store/user/selectors';

import TopicItem from '../../List/Item';

const FlatMode = memo(() => {
  const topicPageSize = useGlobalStore(systemStatusSelectors.topicPageSize);
  const topicSortBy = useUserStore(preferenceSelectors.topicSortBy);
  const topicIncludeCompleted = useUserStore(preferenceSelectors.topicIncludeCompleted);

  const visibleLimit = useChatStore(topicSelectors.sidebarTopicLimit(topicPageSize));
  const [activeTopicId, activeThreadId] = useChatStore((s) => [s.activeTopicId, s.activeThreadId]);

  const selectTopics = useMemo(
    () => topicSelectors.displayTopicsForSidebar(visibleLimit, topicSortBy, topicIncludeCompleted),
    [visibleLimit, topicSortBy, topicIncludeCompleted],
  );
  const activeTopicList = useChatStore(selectTopics, isEqual);

  return (
    <Flexbox gap={1}>
      {activeTopicList?.map((topic) => (
        <TopicItem
          active={activeTopicId === topic.id}
          fav={topic.favorite}
          id={topic.id}
          key={topic.id}
          status={topic.status}
          threadId={activeThreadId}
          title={topic.title}
          userId={topic.userId}
        />
      ))}
      <SidebarMoreChats />
    </Flexbox>
  );
});

FlatMode.displayName = 'FlatMode';

export default FlatMode;
