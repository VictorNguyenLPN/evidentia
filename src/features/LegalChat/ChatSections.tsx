import { ActionIcon, Flexbox, Text } from '@lobehub/ui';
import { SquarePen } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useNavItemMetrics } from '@/features/NavPanel/density';
import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { usePermission } from '@/hooks/usePermission';
import type { ChatTopic } from '@/types/topic';

import { SidebarChatList } from './SidebarChatList';
import { SidebarSection } from './SidebarSection';

export const ChatSections = ({
  pagination,
  topics,
}: {
  pagination?: ReactNode;
  topics: ChatTopic[];
}) => {
  const { t } = useTranslation('topic');
  const navigate = useWorkspaceAwareNavigate();
  const { allowed } = usePermission('create_content');
  const inDrawer = !!useCloseMobileNavDrawer();
  const { sectionTriggerPaddingInline } = useNavItemMetrics();
  const newChatLabel = t('management.actions.newChat');
  const pinned = topics.filter((topic) => !topic.projectId && topic.favorite);
  const chats = topics.filter((topic) => !topic.projectId && !topic.favorite);
  return (
    <Flexbox gap={1}>
      {pinned.length > 0 && (
        <SidebarSection title={t('pinned')}>
          <SidebarChatList topics={pinned} />
        </SidebarSection>
      )}
      {(!inDrawer || chats.length > 0 || pagination) && (
        <SidebarSection
          title={t('sidebar.chats')}
          actions={
            !inDrawer &&
            chats.length > 0 && (
              <ActionIcon
                aria-label={newChatLabel}
                disabled={!allowed}
                icon={SquarePen}
                size="small"
                title={newChatLabel}
                onClick={() => navigate('/')}
              />
            )
          }
        >
          <Flexbox gap={1}>
            {chats.length > 0 ? (
              <SidebarChatList topics={chats} />
            ) : (
              !inDrawer && (
                <Text
                  fontSize={12}
                  style={{ paddingBlock: 6, paddingInline: sectionTriggerPaddingInline }}
                  type="secondary"
                >
                  {t('sidebar.chatsEmpty')}
                </Text>
              )
            )}
            {pagination}
          </Flexbox>
        </SidebarSection>
      )}
    </Flexbox>
  );
};
