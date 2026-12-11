'use client';

import { Button, confirmModal, Flexbox, toast } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { openRenameModal } from '@/components/RenameModal';
import { ChunksBadge } from '@/features/ResourceManager/components/Explorer/ListView/ListItem/ChunkTag';
import { isChunkingSupported } from '@/libs/document-loaders/loaderType';
import { fileService } from '@/services/file';
import { useDocumentStore } from '@/store/document';
import { documentDetailResource } from '@/store/document/slices/document/projection';
import { useFileStore } from '@/store/file';
import type { AsyncTaskStatus } from '@/types/asyncTask';
import type { ResourceItem } from '@/types/resource';

export const ManageDocumentActions = ({ row }: { row: ResourceItem }) => {
  const { t } = useTranslation(['common', 'components']);
  const [indexing, setIndexing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const file = row.sourceType === 'file';
  const id = file ? (row.fileId ?? row.id) : row.id;
  const indexable = file && isChunkingSupported({ fileType: row.fileType, name: row.name });
  const parse = useFileStore((s) => s.parseFilesToChunks);
  const update = useFileStore((s) => s.updateResource);
  const remove = useFileStore((s) => s.deleteResource);
  const refresh = useFileStore((s) => s.refreshFileList);
  const optimisticDocumentDetail = useDocumentStore((s) => s.optimisticDocumentDetail);
  const adoptDocumentDetail = useDocumentStore((s) => s.internal_adoptDocumentDetail);

  return (
    <Flexbox horizontal align={'center'} gap={4} wrap={'wrap'}>
      {indexable && row.chunkingStatus && (
        <ChunksBadge
          chunkCount={row.chunkCount}
          chunkingError={row.chunkingError}
          chunkingStatus={row.chunkingStatus as AsyncTaskStatus}
          embeddingError={row.embeddingError}
          embeddingStatus={row.embeddingStatus as AsyncTaskStatus | null}
          finishEmbedding={row.finishEmbedding}
          id={id}
        />
      )}
      {indexable && !row.chunkingStatus && (
        <Button
          disabled={row._optimistic?.isPending}
          loading={indexing}
          outdent={'start'}
          size={'small'}
          type={'text'}
          onClick={async () => {
            setIndexing(true);
            try {
              await parse([id]);
            } catch {
              toast.error(t('operationFailed'));
            } finally {
              setIndexing(false);
            }
          }}
        >
          {t('FileManager.actions.chunking', { ns: 'components' })}
        </Button>
      )}
      <Button
        disabled={removing || row._optimistic?.isPending}
        outdent={!indexable}
        size={'small'}
        type={'text'}
        onClick={() =>
          openRenameModal({
            defaultValue: row.name,
            onSave: async (name) => {
              try {
                if (file) {
                  if (id === row.id) await update(id, { name });
                  else await fileService.updateFile(id, { name });
                  useFileStore.getState().forgetKnowledgeItems([id, row.id]);
                } else {
                  await optimisticDocumentDetail(id, { filename: name, title: name }, () =>
                    update(id, { name }),
                  );
                }
                await refresh();
              } catch (error) {
                toast.error(t('FileManager.actions.renameError', { ns: 'components' }));
                throw error;
              }
            },
          })
        }
      >
        {t('rename')}
      </Button>
      <Button
        danger
        disabled={row._optimistic?.isPending}
        loading={removing}
        size={'small'}
        type={'text'}
        onClick={() =>
          confirmModal({
            content: t('FileManager.actions.confirmDelete', { ns: 'components' }),
            okButtonProps: { danger: true },
            okText: t('delete'),
            onOk: async () => {
              setRemoving(true);
              const scope = documentDetailResource.scope.get();
              try {
                await remove(row.id, id);
                if (!file) adoptDocumentDetail(id, null, scope);
                await refresh();
              } catch (error) {
                toast.error(t('operationFailed'));
                throw error;
              } finally {
                setRemoving(false);
              }
            },
            title: row.name,
          })
        }
      >
        {t('delete')}
      </Button>
    </Flexbox>
  );
};
