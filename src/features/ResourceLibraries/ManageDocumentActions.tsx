'use client';

import { CUSTOM_DOCUMENT_FILE_TYPE } from '@lobechat/const';
import { exportFile } from '@lobechat/utils/client/exportFile';
import {
  ActionIcon,
  confirmModal,
  createModal,
  type DropdownItem,
  DropdownMenu,
  Flexbox,
  toast,
} from '@lobehub/ui';
import { DownloadIcon, EllipsisIcon, PencilIcon, Share2Icon, Trash2Icon } from 'lucide-react';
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

import { usePrivateRerunAction } from './PrivateRerunButton';
import { ShareResourcePanel } from './ShareResourcePanel';

export const ManageDocumentActions = ({ row }: { row: ResourceItem }) => {
  const { t } = useTranslation(['common', 'components', 'file', 'fileShare']);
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
  const rerun = usePrivateRerunAction({ disabled, row });
  const label = t('libraries.actionsFor', {
    ns: 'file',
    name: row.name || t('pageList.untitled', { ns: 'file' }),
  });
  const download = async () => {
    if (downloading) return;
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
  };
  const items: DropdownItem[] = [
    {
      icon: PencilIcon,
      key: 'rename',
      label: t('rename'),
      onClick: () =>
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
        }),
    },
    ...(file || row.fileType === CUSTOM_DOCUMENT_FILE_TYPE
      ? [
          {
            icon: Share2Icon,
            key: 'share',
            label: t('shareButton.label', { ns: 'fileShare' }),
            onClick: () =>
              createModal({
                content: <ShareResourcePanel resource={{ id, kind: file ? 'file' : 'document' }} />,
                footer: null,
                title: t(file ? 'popover.title' : 'viewers.sharePage', { ns: 'fileShare' }),
                width: 'min(92vw, 440px)',
              }),
          },
        ]
      : []),
    ...(rerun ? [rerun] : []),
    { type: 'divider' },
    {
      danger: true,
      icon: Trash2Icon,
      key: 'delete',
      label: t('delete'),
      onClick: () =>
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
        }),
    },
  ];

  return (
    <Flexbox horizontal align="center" gap={2} style={{ flexShrink: 0 }}>
      <ActionIcon
        aria-label={t('download')}
        disabled={disabled || downloading}
        icon={DownloadIcon}
        loading={downloading}
        size="small"
        title={t('download')}
        onClick={download}
      />
      <DropdownMenu items={items} placement="bottomRight">
        <ActionIcon
          aria-label={label}
          disabled={disabled}
          icon={EllipsisIcon}
          loading={removing}
          size="small"
          title={label}
        />
      </DropdownMenu>
    </Flexbox>
  );
};
