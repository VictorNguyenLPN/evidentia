import { Flexbox } from '@lobehub/ui';

import { TopicList } from '@/features/AgentSidebar/Topic/List';

import { LegalProjects } from './Projects';

export const LegalConversations = () => {
  return (
    <Flexbox gap={1}>
      <LegalProjects />
      <div data-topic-list-root="">
        <TopicList />
      </div>
    </Flexbox>
  );
};
