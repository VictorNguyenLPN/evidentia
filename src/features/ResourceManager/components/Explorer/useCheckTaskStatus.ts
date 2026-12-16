import { useEffect } from 'react';

import { resourceService } from '@/services/resource';
import { getChunkTargetId, useFileStore } from '@/store/file';
import { resourceListResource } from '@/store/file/slices/resource/projection';
import { AsyncTaskStatus } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

type IndexedItem = Pick<ResourceItem, 'chunkingStatus' | 'embeddingStatus' | 'fileId' | 'id'> & {
  sourceType?: string;
};

export const useCheckTaskStatus = (data: IndexedItem[] | undefined) => {
  const startingEmbeddingIds = useFileStore((s) => s.creatingEmbeddingTaskIds);
  const activeFileIds =
    data
      ?.filter(
        (item) =>
          item.sourceType === 'file' &&
          (startingEmbeddingIds.includes(getChunkTargetId(item)) ||
            item.chunkingStatus === AsyncTaskStatus.Pending ||
            item.chunkingStatus === AsyncTaskStatus.Processing ||
            item.embeddingStatus === AsyncTaskStatus.Pending ||
            item.embeddingStatus === AsyncTaskStatus.Processing),
      )
      .map(getChunkTargetId) ?? [];
  const activeKey = JSON.stringify([...new Set(activeFileIds)].sort());
  const scope = resourceListResource.scope.use();
  const origin = useFileStore.getState().getResourceListIdentity();

  // Poll every 5s to check if chunking/embedding status has changed
  useEffect(() => {
    const ids = JSON.parse(activeKey) as string[];
    if (ids.length === 0) return;
    let current = true;
    let pending = false;
    const stillViewingList = () =>
      current && useFileStore.getState().getResourceListIdentity() === origin;

    const interval = setInterval(() => {
      if (pending || !stillViewingList()) return;
      pending = true;
      void resourceService
        .getResourceStatusesByIds(ids)
        .then((items) => {
          if (stillViewingList()) useFileStore.getState().patchLocalResourceStatuses(items);
        })
        .catch((error) => {
          if (stillViewingList()) console.error('Failed to sync knowledge item statuses:', error);
        })
        .finally(() => {
          pending = false;
        });
    }, 5000);

    return () => {
      current = false;
      clearInterval(interval);
    };
  }, [activeKey, origin, scope]);
};
