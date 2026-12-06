import { Flexbox } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { TopicItem } from '@/features/AgentSidebar/Topic/List/Item';
import type { ChatTopic } from '@/types/topic';

import { SidebarSection } from './SidebarSection';

const renderTopic = (topic: ChatTopic) => (
  <TopicItem
    fav={topic.favorite}
    hasGoal={topic.hasGoal}
    id={topic.id}
    key={topic.id}
    metadata={topic.metadata}
    runStartedAt={topic.runStartedAt}
    status={topic.status}
    title={topic.title}
    userId={topic.userId}
  />
);

export const ChatSections = ({ topics }: { topics: ChatTopic[] }) => {
  const { t } = useTranslation('topic');
  const pinned = topics.filter((topic) => !topic.projectId && topic.favorite);
  const chats = topics.filter((topic) => !topic.projectId && !topic.favorite);
  return (
    <Flexbox gap={8}>
      {[
        ...(pinned.length ? [{ title: t('pinned'), topics: pinned }] : []),
        { title: t('sidebar.chats'), topics: chats },
      ].map((section) => (
        <SidebarSection key={section.title} title={section.title}>
          <Flexbox gap={1}>{section.topics.map(renderTopic)}</Flexbox>
        </SidebarSection>
      ))}
    </Flexbox>
  );
};
