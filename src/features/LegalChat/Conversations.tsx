import { Flexbox } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { TopicList } from '@/features/AgentSidebar/Topic/List';
import { useFetchFavorites } from '@/features/Favorites';
import { FavoriteItem } from '@/features/HomeSidebar/Body/Favorites/FavoriteItem';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useHomeStore } from '@/store/home';
import { favoriteSelectors } from '@/store/home/selectors';

import { legalChatPath } from './navigation';
import { LegalProjects } from './Projects';
import { SidebarSection } from './SidebarSection';

const ChatFavorites = () => {
  const { t } = useTranslation('common');
  const { error, isValidating, revalidate } = useFetchFavorites();
  const favorites = useHomeStore(favoriteSelectors.favoriteList);
  const chats = favorites?.filter((favorite) => favorite.type === 'topic');
  const [query] = useSearchParams();
  const activeTopicId = query.get('topic');
  const loadFailed = chats === undefined && !!error;

  if (!chats?.length && !loadFailed) return null;

  return (
    <SidebarSection title={t('favorite.section')}>
      <AsyncBoundary
        data={chats}
        error={error}
        errorVariant="inline"
        isLoading={isValidating}
        loading={<SkeletonList rows={1} />}
        onRetry={revalidate}
      >
        <Flexbox gap={1}>
          {chats?.map((item) => (
            <FavoriteItem
              active={item.targetId === activeTopicId}
              item={{ ...item, path: legalChatPath({ topicId: item.targetId }) }}
              key={item.id}
            />
          ))}
        </Flexbox>
      </AsyncBoundary>
    </SidebarSection>
  );
};

export const LegalConversations = () => {
  return (
    <Flexbox gap={1}>
      <ChatFavorites />
      <LegalProjects />
      <div data-topic-list-root="">
        <TopicList />
      </div>
    </Flexbox>
  );
};
