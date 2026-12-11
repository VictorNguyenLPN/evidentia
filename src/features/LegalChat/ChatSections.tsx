import { ActionIcon, Flexbox } from '@lobehub/ui';
import { SquarePen } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { TopicItem } from '@/features/AgentSidebar/Topic/List/Item';
import { EmptyNavItem } from '@/features/NavPanel/components/EmptyNavItem';
import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { usePermission } from '@/hooks/usePermission';
import type { ChatTopic } from '@/types/topic';

import { SidebarSection } from './SidebarSection';

const renderTopic = (topic: ChatTopic) => (
  <TopicItem
    hideIcon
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
  const navigate = useWorkspaceAwareNavigate();
  const { allowed } = usePermission('create_content');
  const inDrawer = !!useCloseMobileNavDrawer();
  const startTopic = () => navigate('/');
  const pinned = topics.filter((topic) => !topic.projectId && topic.favorite);
  const chats = topics.filter((topic) => !topic.projectId && !topic.favorite);
  return (
    <Flexbox gap={1}>
      {[
        ...(pinned.length ? [{ title: t('pinned'), topics: pinned, canCreate: false }] : []),
        ...(!inDrawer || chats.length
          ? [{ title: t('sidebar.chats'), topics: chats, canCreate: !inDrawer }]
          : []),
      ].map((section) => (
        <SidebarSection
          key={section.title}
          title={section.title}
          actions={
            section.canCreate ? (
              <ActionIcon
                aria-label={t('actions.addNewTopic')}
                disabled={!allowed}
                icon={SquarePen}
                size="small"
                title={t('actions.addNewTopic')}
                onClick={startTopic}
              />
            ) : undefined
          }
        >
          {section.topics.length ? (
            <Flexbox gap={1}>{section.topics.map(renderTopic)}</Flexbox>
          ) : (
            <EmptyNavItem
              disabled={!allowed}
              title={t('actions.addNewTopic')}
              onClick={startTopic}
            />
          )}
        </SidebarSection>
      ))}
    </Flexbox>
  );
};
