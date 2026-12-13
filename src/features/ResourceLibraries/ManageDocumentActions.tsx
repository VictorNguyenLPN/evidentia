'use client';

import { CUSTOM_DOCUMENT_FILE_TYPE } from '@lobechat/const';
import { exportFile } from '@lobechat/utils/client/exportFile';
import { Button, confirmModal, createModal, Flexbox, toast } from '@lobehub/ui';
import { DownloadIcon, PencilIcon, Share2Icon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { openRenameModal } from '@/components/RenameModal';
import { documentService } from '@/services/document';
import { fileService } from '@/services/file';
import { useDocumentStore } from '@/store/document';
import { documentDetailResource } from '@/store/document/slices/document/projection';
import { useFileStore } from '@/store/file';
import type { ResourceItem } from '@/types/resource';
import { downloadFile } from '@/utils/client/downloadFile';
import { exportFileName } from '@/utils/exportTextFile';

import { PrivateRerunButton } from './PrivateRerunButton';
import { ShareResourcePanel } from './ShareResourcePanel';

export const ManageDocumentActions = ({ row }: { row: ResourceItem }) => {
  const { t } = useTranslation(['common', 'components', 'fileShare']);
  const [downloading, setDownloading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const file = row.sourceType === 'file';
  const id = file ? (row.fileId ?? row.id) : row.id;
  const update = useFileStore((s) => s.updateResource);
  const remove = useFileStore((s) => s.deleteResource);
  const refresh = useFileStore((s) => s.refreshFileList);
  const optimisticDocumentDetail = useDocumentStore((s) => s.optimisticDocumentDetail);
  const adoptDocumentDetail = useDocumentStore((s) => s.internal_adoptDocumentDetail);
  const disabled = removing || row._optimistic?.isPending;

  return (
    <Flexbox horizontal align={'center'} gap={4} wrap={'nowrap'}>
      <Button
        aria-label={t('rename')}
        disabled={disabled}
        icon={PencilIcon}
        size={'small'}
        title={t('rename')}
        variant={'ghost'}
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
      />
      <Button
        aria-label={t('download')}
        disabled={disabled}
        icon={DownloadIcon}
        loading={downloading}
        size={'small'}
        title={t('download')}
        variant={'ghost'}
        onClick={async () => {
          setDownloading(true);
          try {
            if (file) {
              await downloadFile(await fileService.getReadableUrl(id), row.name, false);
            } else {
              const page = await documentService.getDocumentById(id);
              if (!page) throw new Error('Page not found');
              exportFile(page.content ?? '', exportFileName(row.name, 'md'));
            }
          } catch {
            toast.error(t('FileManager.actions.downloadError', { ns: 'components' }));
          } finally {
            setDownloading(false);
          }
        }}
      />
      {(file || row.fileType === CUSTOM_DOCUMENT_FILE_TYPE) && (
        <Button
          aria-label={t('shareButton.label', { ns: 'fileShare' })}
          disabled={disabled}
          icon={Share2Icon}
          size={'small'}
          title={t('shareButton.label', { ns: 'fileShare' })}
          variant={'ghost'}
          onClick={() =>
            createModal({
              content: <ShareResourcePanel resource={{ id, kind: file ? 'file' : 'document' }} />,
              footer: null,
              title: t(file ? 'popover.title' : 'viewers.sharePage', { ns: 'fileShare' }),
              width: 'min(92vw, 440px)',
            })
          }
        />
      )}
      <PrivateRerunButton disabled={disabled} row={row} />
      <Button
        danger
        aria-label={t('delete')}
        disabled={disabled}
        icon={Trash2Icon}
        loading={removing}
        size={'small'}
        title={t('delete')}
        variant={'ghost'}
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
      />
    </Flexbox>
  );
};
