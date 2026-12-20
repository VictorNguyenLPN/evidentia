import { Flexbox } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { TopicList } from '@/features/AgentSidebar/Topic/List';
import { useFetchFavorites } from '@/features/Favorites';
import { FavoriteItem } from '@/features/HomeSidebar/Body/Favorites/FavoriteItem';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useHomeStore } from '@/store/home';
import { favoriteSelectors } from '@/store/home/selectors';

import { LegalProjects } from './Projects';
import { SharedConversations } from './SharedConversations';
import { SidebarSection } from './SidebarSection';

const SidebarFavorites = () => {
  const { t } = useTranslation('common');
  const { error, isValidating, revalidate } = useFetchFavorites();
  const favorites = useHomeStore(favoriteSelectors.favoriteList);
  const items = favorites?.filter(
    ({ type }) => type !== 'project' && type !== 'library' && type !== 'topic',
  );
  const loadFailed = items === undefined && !!error;

  if (!items?.length && !loadFailed) return null;

  return (
    <SidebarSection title={t('favorite.section')}>
      <AsyncBoundary
        data={items}
        error={error}
        errorVariant="inline"
        isLoading={isValidating}
        loading={<SkeletonList rows={1} />}
        onRetry={revalidate}
      >
        <Flexbox gap={1}>
          {items?.map((item) => (
            <FavoriteItem item={item} key={item.id} />
          ))}
        </Flexbox>
      </AsyncBoundary>
    </SidebarSection>
  );
};

export const LegalConversations = () => {
  return (
    <Flexbox gap={1}>
      <SidebarFavorites />
      <LegalProjects />
      <SharedConversations />
      <div data-topic-list-root="">
        <TopicList />
      </div>
    </Flexbox>
  );
};
