'use client';

import { Flexbox } from '@lobehub/ui';
import isEqual from 'fast-deep-equal';
import { memo, useMemo } from 'react';

import { ChatSections } from '@/features/LegalChat/ChatSections';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';
import { useUserStore } from '@/store/user';
import { preferenceSelectors } from '@/store/user/selectors';

import { useScrollActiveTopicIntoView } from '../../hooks/useScrollActiveTopicIntoView';
import { SidebarMoreChats } from '../../SidebarMoreChats';
import { useScopedSidebarTopics } from '../../useScopedTopics';

const FlatMode = memo(() => {
  const topicPageSize = useGlobalStore(systemStatusSelectors.topicPageSize);
  const topicSortBy = useUserStore(preferenceSelectors.topicSortBy);
  const topicIncludeCompleted = useUserStore(preferenceSelectors.topicIncludeCompleted);

  const [agentActiveTopicId, showAgentPagination] = useChatStore((s) => [
    s.activeTopicId,
    topicSelectors.hasMoreTopics(s) || topicSelectors.isExpandingPageSize(s),
  ]);

  const visibleLimit = useChatStore(topicSelectors.sidebarTopicLimit(topicPageSize));
  const selectTopics = useMemo(
    () => topicSelectors.displayTopicsForSidebar(visibleLimit, topicSortBy, topicIncludeCompleted),
    [visibleLimit, topicSortBy, topicIncludeCompleted],
  );
  const agentTopicList = useChatStore(selectTopics, isEqual);
  const scoped = useScopedSidebarTopics(topicPageSize, topicSortBy, 'flat', topicIncludeCompleted);
  const activeTopicList = scoped.scope ? scoped.topics : agentTopicList;
  const activeTopicId = scoped.scope ? scoped.activeTopicId : agentActiveTopicId;
  const scopedPagination = scoped.scope ? scoped : undefined;
  const showPagination = scopedPagination?.hasMore ?? showAgentPagination;
  const renderedTopicIds = useMemo(
    () => activeTopicList?.map((topic) => topic.id).join(':') ?? '',
    [activeTopicList],
  );
  const listRef = useScrollActiveTopicIntoView(activeTopicId, renderedTopicIds);

  return (
    <Flexbox ref={listRef}>
      <ChatSections
        pagination={showPagination && <SidebarMoreChats scoped={scopedPagination} />}
        topics={activeTopicList ?? []}
      />
    </Flexbox>
  );
});

FlatMode.displayName = 'FlatMode';

export { FlatMode };
