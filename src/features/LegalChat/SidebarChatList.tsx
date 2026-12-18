import { Flexbox } from '@lobehub/ui';

import { TopicItem } from '@/features/AgentSidebar/Topic/List/Item';
import type { ProjectTopic } from '@/store/projectWorkingDirectory/projection';
import type { ChatTopic } from '@/types/topic';

export const SidebarChatList = ({ topics }: { topics: (ChatTopic | ProjectTopic)[] }) => (
  <Flexbox gap={1}>
    {topics.map((topic) => (
      <TopicItem
        hideIcon
        fav={topic.favorite ?? false}
        hasGoal={topic.hasGoal}
        id={topic.id}
        key={topic.id}
        metadata={topic.metadata ?? undefined}
        status={topic.status}
        title={topic.title ?? ''}
        userId={topic.userId}
      />
    ))}
  </Flexbox>
);
