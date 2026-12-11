import { useEffect } from 'react';

import { resourceService } from '@/services/resource';
import { getChunkTargetId, useFileStore } from '@/store/file';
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
  const activeKey = activeFileIds.join(',');

  // Poll every 5s to check if chunking/embedding status has changed
  useEffect(() => {
    if (activeFileIds.length === 0) return;
    let current = true;

    const interval = setInterval(() => {
      void resourceService
        .getResourceStatusesByIds(activeFileIds)
        .then((items) => {
          if (current) useFileStore.getState().patchLocalResourceStatuses(items);
        })
        .catch((error) => {
          console.error('Failed to sync knowledge item statuses:', error);
        });
    }, 5000);

    return () => {
      current = false;
      clearInterval(interval);
    };
  }, [activeKey]);
};
