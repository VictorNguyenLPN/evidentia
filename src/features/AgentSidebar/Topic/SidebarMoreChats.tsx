'use client';

import { Button } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';

interface SidebarMoreChatsProps {
  scoped?: { hasMore: boolean; loadMore: () => void };
}

export const SidebarMoreChats = ({ scoped }: SidebarMoreChatsProps) => {
  const { t } = useTranslation('chat');
  const { paddingInline, rowHeight } = useNavItemMetrics();
  const [hasMore, loading, expanding, error, loadMore] = useChatStore((s) => [
    topicSelectors.hasMoreTopics(s),
    topicSelectors.isLoadingMoreTopics(s),
    topicSelectors.isExpandingPageSize(s),
    topicSelectors.loadMoreTopicsError(s),
    s.loadMoreTopics,
  ]);

  if (!scoped && expanding) return <SkeletonList rows={3} />;
  if (!(scoped ? scoped.hasMore : hasMore)) return null;
  if (!scoped && error)
    return <AsyncError error={error} retrying={loading} variant="inline" onRetry={loadMore} />;

  return (
    <Button
      block
      loading={!scoped && loading}
      size="small"
      style={{ height: rowHeight, paddingInline }}
      variant="text"
      onClick={scoped?.loadMore ?? loadMore}
    >
      {t('topic.showMoreChats')}
    </Button>
  );
};
