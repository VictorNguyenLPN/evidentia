import { useFileStore } from '@/store/file';
import { useFetchResources } from '@/store/file/slices/resource/hooks';
import {
  normalizeResourceListParams,
  resourceListResource,
} from '@/store/file/slices/resource/projection';
import { type FilesTabs, SortType } from '@/types/files';

export const usePrivateDocuments = (
  query: string,
  category: FilesTabs | undefined,
  view: 'mine' | 'shared',
) => {
  const params = {
    flatDocuments: true,
    category,
    personalSharesOnly: view === 'shared',
    q: query,
    showFilesInKnowledgeBase: true,
    sortType: SortType.Desc,
  };
  const sync = useFetchResources(params);
  const requested = normalizeResourceListParams(params);
  const entry = useFileStore((s) => s.resourceListEntry);
  const current =
    entry?.queryParams &&
    requested &&
    resourceListResource.query(entry.queryParams) === resourceListResource.query(requested)
      ? entry
      : undefined;

  return {
    ...sync,
    documents: current?.items,
    hasMore: current?.hasMore ?? false,
    isLoading: !current && (!sync.error || sync.isValidating),
    isLoadingMore: current?.isLoadingMore ?? false,
    loadMoreError: current?.loadMoreError,
  };
};
