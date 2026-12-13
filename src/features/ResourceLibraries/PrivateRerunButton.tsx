import {
  Button,
  createModal,
  ModalFooter,
  RadioGroup,
  Text,
  toast,
  useModalContext,
} from '@lobehub/ui';
import { RotateCwIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { isChunkingSupported } from '@/libs/document-loaders/loaderType';
import { lambdaQuery } from '@/libs/trpc/client';
import { useFileStore } from '@/store/file';
import { AsyncTaskStatus, type FileIndexingStage } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

import { isIndexing } from './PrivateIndexingControls';

const rerunOptions = {
  chunk: { confirm: 'libraries.restartChunkingConfirm', label: 'libraries.restartChunking' },
  embedding: { confirm: 'libraries.restartEmbeddingConfirm', label: 'libraries.restartEmbedding' },
  both: { confirm: 'libraries.restartBothConfirm', label: 'libraries.restartBoth' },
} as const;

const RerunDialog = ({
  canChunk,
  canEmbed,
  retryStage,
  row,
}: {
  canChunk: boolean;
  canEmbed: boolean;
  retryStage?: FileIndexingStage;
  row: ResourceItem;
}) => {
  const { t } = useTranslation(['file', 'common']);
  const { close } = useModalContext();
  const queries = lambdaQuery.useUtils();
  const control = useFileStore((s) => s.controlFileIndexing);
  const [selection, setSelection] = useState<keyof typeof rerunOptions | undefined>(retryStage);
  const [pending, setPending] = useState(false);

  const run = async () => {
    if (!selection || pending) return;
    const id = row.fileId ?? row.id;
    const chunk = selection !== 'embedding';
    setPending(true);
    try {
      await control({
        action: 'restart',
        ...(chunk && { expectedEmbeddingTaskId: row.embeddingTaskId ?? null }),
        ...(selection === 'both' && { embedAfterChunking: true }),
        id,
        stage: chunk ? 'chunk' : 'embedding',
        taskId: (chunk ? row.chunkTaskId : row.embeddingTaskId) ?? null,
      });
      if (chunk) await queries.chunk.getChunksByFileId.reset({ id });
      close();
    } catch {
      toast.error(t('operationFailed', { ns: 'common' }));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('libraries.restart')}>
          {!retryStage && (
            <RadioGroup
              aria-label={t('libraries.restart')}
              disabled={pending}
              horizontal={false}
              value={selection ?? ''}
              options={Object.entries(rerunOptions).map(([value, option]) => ({
                disabled: value === 'embedding' ? !canEmbed : !canChunk,
                label: t(option.label),
                value,
              }))}
              onChange={(value) => setSelection(value as keyof typeof rerunOptions)}
            />
          )}
          {selection && (
            <Text type={'secondary'}>{t(rerunOptions[selection].confirm, { name: row.name })}</Text>
          )}
        </ModalSection>
      </ModalBody>
      <ModalFooter>
        <Button disabled={pending} onClick={close}>
          {t('cancel', { ns: 'common' })}
        </Button>
        <Button danger disabled={!selection} loading={pending} type={'primary'} onClick={run}>
          {t('libraries.restart')}
        </Button>
      </ModalFooter>
    </>
  );
};

export const usePrivateRerunAction = ({
  disabled,
  retryStage,
  row,
}: {
  disabled?: boolean;
  retryStage?: FileIndexingStage;
  row: ResourceItem;
}) => {
  const { t } = useTranslation(['file', 'common']);
  if (
    row.sourceType !== 'file' ||
    !isChunkingSupported({ fileType: row.fileType, name: row.name }) ||
    (!row.chunkTaskId && !row.embeddingTaskId)
  )
    return null;

  const embeddingRunning = isIndexing(row.embeddingStatus);
  const canChunk = !!row.chunkTaskId && !isIndexing(row.chunkingStatus) && !embeddingRunning;
  const canEmbed =
    !!row.embeddingTaskId &&
    row.chunkingStatus === AsyncTaskStatus.Success &&
    !!row.chunkCount &&
    !embeddingRunning;
  const canRun =
    retryStage === 'chunk'
      ? canChunk
      : retryStage === 'embedding'
        ? canEmbed
        : canChunk || canEmbed;
  const title = retryStage ? t('retry', { ns: 'common' }) : t('libraries.restart');

  return {
    disabled: disabled || !canRun,
    icon: RotateCwIcon,
    key: 'rerun-indexing',
    label: title,
    onClick: () =>
      createModal({
        content: (
          <RerunDialog canChunk={canChunk} canEmbed={canEmbed} retryStage={retryStage} row={row} />
        ),
        footer: null,
        title,
        width: 'min(92vw, 400px)',
      }),
  };
};

export const PrivateRerunButton = (props: Parameters<typeof usePrivateRerunAction>[0]) => {
  const action = usePrivateRerunAction(props);
  if (!action) return null;

  return (
    <Button
      aria-label={action.label}
      disabled={action.disabled}
      icon={action.icon}
      size={'small'}
      title={action.label}
      variant={'ghost'}
      onClick={action.onClick}
    >
      {props.retryStage ? action.label : undefined}
    </Button>
  );
};
