import { Flexbox, Icon, Tag, Tooltip } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { BoltIcon, Loader2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { FileParsingStatus } from '@/components/FileParsingStatus';
import { useFileStore } from '@/store/file';
import { AsyncTaskStatus, FILE_INDEXING_STOPPED } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

import { isIndexing, PrivateIndexingControls } from './PrivateIndexingControls';
import { PrivateRerunButton } from './PrivateRerunButton';

const styles = stylex.create({
  errorBadge: { backgroundColor: { 'default': null, ':hover': cssVar.colorErrorBgHover } },
  successBadge: { backgroundColor: { 'default': null, ':hover': cssVar.colorSuccessBgHover } },
  countButton: {
    backgroundColor: 'transparent',
    borderRadius: cssVar.borderRadiusSM,
    borderWidth: 0,
    cursor: 'pointer',
    display: 'inline-flex',
    outlineColor: { 'default': null, ':focus-visible': cssVar.colorPrimary },
    outlineOffset: { 'default': null, ':focus-visible': 2 },
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineWidth: { 'default': null, ':focus-visible': 2 },
    padding: 0,
    verticalAlign: 'middle',
  },
});

export const PrivateDocumentChunkingStatus = ({
  canEdit,
  row,
}: {
  canEdit: boolean;
  row: ResourceItem;
}) => {
  const { t } = useTranslation(['file', 'components']);
  const openChunkDrawer = useFileStore((s) => s.openChunkDrawer);
  const status = row.chunkingStatus;
  const { chunkCount } = row;
  const failed = status === AsyncTaskStatus.Error;
  const id = row.fileId ?? row.id;

  let label;
  if (chunkCount != null && (status === AsyncTaskStatus.Success || (failed && chunkCount > 0))) {
    const badge = failed ? (
      <FileParsingStatus
        chunkingError={row.chunkingError}
        chunkingStatus={status}
        className={stylex.props(canEdit && styles.errorBadge).className}
        errorLabel={`${t('libraries.failed')} · ${chunkCount}`}
      />
    ) : (
      <Tag
        color={'success'}
        icon={<Icon icon={BoltIcon} />}
        variant={'filled'}
        {...stylex.props(canEdit && styles.successBadge)}
      >
        {chunkCount}
      </Tag>
    );
    const viewChunks = t('libraries.viewChunks', { count: chunkCount });
    label = canEdit ? (
      <button
        aria-label={failed ? `${viewChunks}. ${t('libraries.failed')}` : viewChunks}
        type={'button'}
        {...stylex.props(styles.countButton)}
        onClick={() => openChunkDrawer(id)}
      >
        {badge}
      </button>
    ) : (
      badge
    );
  } else if (status === AsyncTaskStatus.Success) {
    label = '—';
  } else if (status === FILE_INDEXING_STOPPED) {
    label = <Tag color={'gray'}>{t('libraries.stopped')}</Tag>;
  } else if (status === AsyncTaskStatus.Pending) {
    label = <Tag color={'gray'}>{t('libraries.chunkingQueued')}</Tag>;
  } else if (status === AsyncTaskStatus.Processing) {
    label = (
      <Tooltip
        styles={{ root: { pointerEvents: 'none' } }}
        title={t('FileParsingStatus.chunks.status.processingTip', { ns: 'components' })}
      >
        <Tag color={'gray'} icon={<Icon spin icon={Loader2Icon} />} variant={'filled'}>
          {t('FileParsingStatus.chunks.status.processing', { ns: 'components' })}
        </Tag>
      </Tooltip>
    );
  } else if (failed) {
    label = (
      <FileParsingStatus
        chunkingError={row.chunkingError}
        chunkingStatus={status}
        errorLabel={t('libraries.failed')}
      />
    );
  } else if (!canEdit) {
    label = t('libraries.chunkingNotStarted');
  }

  return (
    <Flexbox horizontal align={'center'} gap={4} wrap={'wrap'}>
      {label}
      {canEdit && failed && (
        <PrivateRerunButton disabled={row._optimistic?.isPending} retryStage={'chunk'} row={row} />
      )}
      <PrivateIndexingControls
        canEdit={canEdit}
        disabled={!isIndexing(status) && isIndexing(row.embeddingStatus)}
        row={row}
        stage={'chunk'}
      />
    </Flexbox>
  );
};
