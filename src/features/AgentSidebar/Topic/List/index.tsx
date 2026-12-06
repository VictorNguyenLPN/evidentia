'use client';

import { memo } from 'react';

import { useFetchActiveTopicDetail } from '@/hooks/useFetchActiveTopicDetail';
import { useFetchChatTopics } from '@/hooks/useFetchChatTopics';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';

import { AllTopicsDrawer } from '../AllTopicsDrawer';
import { FlatMode } from '../TopicListContent/FlatMode';
import { TopicListSkeleton } from './TopicListSkeleton';

const TopicList = memo(() => {
  const isUndefinedTopics = useChatStore((s) => topicSelectors.isUndefinedTopics(s));

  const [allTopicsDrawerOpen, closeAllTopicsDrawer] = useChatStore((s) => [
    s.allTopicsDrawerOpen,
    s.closeAllTopicsDrawer,
  ]);

  useFetchChatTopics();
  useFetchActiveTopicDetail();

  // The agent route loader seeds this session's persisted page before the layout
  // commits (`agentChatTopicListLoader`), so a frame painted here already has
  // rows. The skeleton is left for the cases that genuinely have nothing
  // persisted yet, or a storage read that never lands — never as a mount tax.
  if (isUndefinedTopics) return <TopicListSkeleton />;

  return (
    <>
      <FlatMode />
      <AllTopicsDrawer open={allTopicsDrawerOpen} onClose={closeAllTopicsDrawer} />
    </>
  );
});

export { TopicList };
