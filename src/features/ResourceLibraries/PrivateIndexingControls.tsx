import { Button, toast } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useFileStore } from '@/store/file';
import { AsyncTaskStatus, FILE_INDEXING_STOPPED, type FileIndexingStage } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

export const isIndexing = (status?: string | null) =>
  status === AsyncTaskStatus.Processing || status === AsyncTaskStatus.Pending;

const actionLabel = {
  resume: 'libraries.resume',
  stop: 'libraries.stop',
} as const;

export const PrivateIndexingControls = ({
  canEdit,
  disabled = false,
  row,
  stage,
}: {
  canEdit: boolean;
  disabled?: boolean;
  row: ResourceItem;
  stage: FileIndexingStage;
}) => {
  const { t } = useTranslation(['file', 'common']);
  const [pending, setPending] = useState(false);
  const control = useFileStore((s) => s.controlFileIndexing);
  if (!canEdit) return null;

  const chunk = stage === 'chunk';
  const taskId = (chunk ? row.chunkTaskId : row.embeddingTaskId) ?? null;
  const status = chunk ? row.chunkingStatus : row.embeddingStatus;
  const running = isIndexing(status);
  const action = !status
    ? 'start'
    : !chunk && running
      ? 'stop'
      : !chunk && status === FILE_INDEXING_STOPPED
        ? 'resume'
        : undefined;
  if (!action) return null;
  const locked = disabled || row._optimistic?.isPending;

  const run = async () => {
    setPending(true);
    try {
      const id = row.fileId ?? row.id;
      await control({ action, id, stage, taskId });
    } catch {
      toast.error(t('operationFailed', { ns: 'common' }));
    } finally {
      setPending(false);
    }
  };

  return (
    <Button
      disabled={pending || !!locked || (action !== 'start' && !taskId)}
      loading={pending}
      outdent={action === 'start' ? 'start' : undefined}
      size={'small'}
      style={action === 'start' ? { borderInlineStartWidth: 0 } : undefined}
      type={'text'}
      aria-label={
        action === 'start'
          ? t(chunk ? 'libraries.startChunking' : 'libraries.startEmbedding')
          : undefined
      }
      onClick={run}
    >
      {t(
        action === 'start'
          ? chunk
            ? 'libraries.startChunking'
            : 'libraries.startEmbedding'
          : actionLabel[action],
      )}
    </Button>
  );
};
