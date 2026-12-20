'use client';

import { Button } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { SkeletonList } from '@/features/NavPanel/components/SkeletonList';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { useChatStore } from '@/store/chat';
import { topicSelectors } from '@/store/chat/selectors';

interface SidebarMoreChatsProps {
  scoped?: { hasMore: boolean; loadMore: () => void };
}

export const SidebarMoreChats = ({ scoped }: SidebarMoreChatsProps) => {
  const { t } = useTranslation(['chat', 'error']);
  const { paddingInline, rowHeight } = useNavItemMetrics();
  const [hasMore, loading, expanding, error, loadMore] = useChatStore((s) => [
    topicSelectors.hasMoreTopics(s),
    topicSelectors.isLoadingMoreTopics(s),
    topicSelectors.isExpandingPageSize(s),
    topicSelectors.loadMoreTopicsError(s),
    s.loadMoreTopics,
  ]);

  if (!scoped && expanding)
    return (
      <div aria-label={t('topic.loadingMoreChats')} role="status">
        <SkeletonList rows={3} />
      </div>
    );
  if (!(scoped ? scoped.hasMore : hasMore)) return null;
  const failure = scoped ? undefined : error;
  const showAction = !failure || normalizeAsyncError(failure).retryable;
  const isLoading = !scoped && loading;

  return (
    <>
      <div role="status">
        {!!failure && (
          <AsyncError error={failure} title={t('topic.loadMoreChatsError')} variant="inline" />
        )}
      </div>
      {showAction && (
        <Button
          block
          aria-busy={isLoading || undefined}
          loading={isLoading}
          size="small"
          style={{ minHeight: rowHeight, paddingInline }}
          variant="text"
          onClick={scoped?.loadMore ?? loadMore}
        >
          {isLoading
            ? t('topic.loadingMoreChats')
            : failure
              ? t('error.retry', { ns: 'error' })
              : t('topic.showMoreChats')}
        </Button>
      )}
    </>
  );
};
