'use client';

import {
  ActionIcon,
  confirmModal,
  type DropdownItem,
  DropdownMenu,
  Flexbox,
  toast,
} from '@lobehub/ui';
import { DownloadIcon, EllipsisIcon, PencilIcon, Share2Icon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { openRenameModal } from '@/components/RenameModal';
import { fileService } from '@/services/file';
import { useFileStore } from '@/store/file';
import type { ResourceItem } from '@/types/resource';
import { downloadFile } from '@/utils/client/downloadFile';

import { usePrivateRerunAction } from './PrivateRerunButton';
import { openShareResourcePanel } from './ShareResourcePanel';

export const ManageFileActions = ({ row }: { row: ResourceItem }) => {
  const { t } = useTranslation(['common', 'components', 'file', 'fileShare']);
  const [downloading, setDownloading] = useState(false);
  const [removing, setRemoving] = useState(false);
  const id = row.fileId ?? row.id;
  const update = useFileStore((s) => s.updateResource);
  const remove = useFileStore((s) => s.deleteResource);
  const refresh = useFileStore((s) => s.refreshFileList);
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
      await downloadFile(await fileService.getReadableUrl(id), row.name, false);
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
              if (id === row.id) await update(id, { name });
              else await fileService.updateFile(id, { name });
              useFileStore.getState().forgetKnowledgeItems([id, row.id]);
              await refresh();
            } catch (error) {
              toast.error(t('FileManager.actions.renameError', { ns: 'components' }));
              throw error;
            }
          },
        }),
    },
    {
      icon: Share2Icon,
      key: 'share',
      label: t('shareButton.label', { ns: 'fileShare' }),
      onClick: () =>
        openShareResourcePanel({ id, kind: 'file' }, t('popover.title', { ns: 'fileShare' })),
    },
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
            try {
              await remove(row.id, id);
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
