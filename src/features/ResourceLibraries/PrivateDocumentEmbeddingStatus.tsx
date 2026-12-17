import { Flexbox, Icon, Tag, Text } from '@lobehub/ui';
import { Loader2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { EmbeddingStatus } from '@/components/FileParsingStatus/EmbeddingStatus';
import { AsyncTaskStatus, FILE_INDEXING_STOPPED } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

import { isIndexing, PrivateIndexingControls } from './PrivateIndexingControls';
import { PrivateRerunButton } from './PrivateRerunButton';

export const PrivateDocumentEmbeddingStatus = ({
  canEdit,
  row,
}: {
  canEdit: boolean;
  row: ResourceItem;
}) => {
  const { t, i18n } = useTranslation(['components', 'file']);

  const { embeddedChunkCount = 0, embeddingStatus } = row;
  const chunkCount = row.chunkingStatus === AsyncTaskStatus.Success ? row.chunkCount : null;
  const running = isIndexing(embeddingStatus);
  const stopped = embeddingStatus === FILE_INDEXING_STOPPED;
  const failed = embeddingStatus === AsyncTaskStatus.Error;
  const controls = (
    <PrivateIndexingControls
      canEdit={canEdit}
      disabled={!chunkCount && !running}
      row={row}
      stage={'embedding'}
    />
  );
  if (!chunkCount && !running && !stopped && !failed)
    return (
      <Text type={'secondary'}>
        {t(
          chunkCount === 0 ? 'libraries.embeddingNoChunks' : 'libraries.embeddingWaitingForChunks',
          { ns: 'file' },
        )}
      </Text>
    );

  // Round down so only a fully embedded file can show 100%.
  const percent = chunkCount
    ? Math.min(100, Math.floor((embeddedChunkCount * 100) / chunkCount))
    : 0;
  const progressLabel =
    chunkCount && (embeddedChunkCount > 0 || running || stopped)
      ? new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(percent / 100)
      : undefined;
  let label;
  if (failed) {
    label = (
      <EmbeddingStatus
        embeddingError={row.embeddingError}
        embeddingStatus={AsyncTaskStatus.Error}
        errorLabel={t('libraries.failed', { ns: 'file' })}
      />
    );
  } else if (running || stopped || progressLabel) {
    const statusLabel = stopped ? t('libraries.stopped', { ns: 'file' }) : undefined;
    const color = stopped ? 'warning' : percent === 100 ? 'success' : 'gray';
    label = (
      <Tag
        color={color}
        icon={running ? <Icon spin icon={Loader2Icon} /> : undefined}
        variant={'filled'}
      >
        {[statusLabel, progressLabel].filter(Boolean).join(' · ')}
      </Tag>
    );
  } else if (!canEdit) {
    label = <Text type={'secondary'}>{t('libraries.chunkingNotStarted', { ns: 'file' })}</Text>;
  }

  return (
    <Flexbox horizontal align={'center'} gap={6} wrap={'wrap'}>
      {label}
      {canEdit && failed ? (
        <PrivateRerunButton
          disabled={row._optimistic?.isPending}
          retryStage={'embedding'}
          row={row}
        />
      ) : (
        controls
      )}
    </Flexbox>
  );
};
