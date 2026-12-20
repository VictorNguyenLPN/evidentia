import { CUSTOM_DOCUMENT_FILE_TYPE, HTML_DOCUMENT_FILE_TYPE } from '@lobechat/const';
import {
  ActionIcon,
  confirmModal,
  copyToClipboard,
  type DropdownItem,
  DropdownMenu,
  toast,
} from '@lobehub/ui';
import {
  CopyPlus,
  DownloadIcon,
  EllipsisIcon,
  Link2,
  PencilIcon,
  Share2Icon,
  Trash2Icon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { openRenameModal } from '@/components/RenameModal';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { usePermission } from '@/hooks/usePermission';
import { documentService } from '@/services/document';
import { invalidateDocumentMutation } from '@/services/document/invalidation';
import { useDocumentStore } from '@/store/document';
import { documentDetailResource } from '@/store/document/slices/document/projection';
import { useFileStore } from '@/store/file';
import { useHeaderActionSize } from '@/styles/density';
import { exportHtmlDocument, exportMarkdownFile } from '@/utils/exportTextFile';

import { openShareResourcePanel } from './ShareResourcePanel';

interface SpacesPageActionsInput {
  canManage?: boolean;
  canRename?: boolean;
  fileType: string;
  getMarkdown?: () => string | undefined;
  id: string;
  onDeleted?: () => void;
  path: string;
  saveTitle?: (title: string) => Promise<void>;
  title: string;
}

export const useSpacesPageActions = ({
  canManage = false,
  canRename = canManage,
  fileType,
  getMarkdown,
  id,
  onDeleted,
  path,
  saveTitle,
  title,
}: SpacesPageActionsInput): DropdownItem[] => {
  const { t } = useTranslation(['file', 'common', 'components', 'fileShare']);
  const workspace = useActiveWorkspaceSlug();
  const workspaceId = useActiveWorkspaceId();
  const { allowed: canCreatePage } = usePermission('create_content');
  const duplicate = useFileStore((s) => s.duplicateDocument);
  const remove = useFileStore((s) => s.deleteResource);
  const refresh = useFileStore((s) => s.refreshFileList);
  const optimisticDetail = useDocumentStore((s) => s.optimisticDocumentDetail);
  const adoptDetail = useDocumentStore((s) => s.internal_adoptDocumentDetail);
  const actions: DropdownItem[] = [];

  if (canRename) {
    actions.push({
      icon: PencilIcon,
      key: 'rename',
      label: t('rename', { ns: 'common' }),
      onClick: () =>
        openRenameModal({
          defaultValue: title,
          onSave: async (name) => {
            try {
              if (saveTitle) await saveTitle(name);
              else
                await optimisticDetail(id, { filename: name, title: name }, () =>
                  documentService.updateDocument({ id, title: name }),
                );
              await invalidateDocumentMutation({ documentId: id, refreshResources: true });
            } catch {
              return t('FileManager.actions.renameError', { ns: 'components' });
            }
          },
        }),
    });
  }

  if (canManage && !workspaceId && fileType === CUSTOM_DOCUMENT_FILE_TYPE) {
    actions.push({
      icon: Share2Icon,
      key: 'share',
      label: t('shareButton.label', { ns: 'fileShare' }),
      onClick: () =>
        openShareResourcePanel(
          { id, kind: 'document' },
          t('viewers.sharePage', { ns: 'fileShare' }),
        ),
    });
  }

  actions.push({
    icon: Link2,
    key: 'copy-link',
    label: t('pageEditor.menu.copyLink'),
    onClick: async () => {
      try {
        await copyToClipboard(
          new URL(buildWorkspaceAwarePath(path, workspace), window.location.origin).href,
        );
        toast.success(t('pageEditor.linkCopied'));
      } catch {
        toast.error(t('operationFailed', { ns: 'common' }));
      }
    },
  });

  if (!canManage) return actions;

  actions.push(
    {
      disabled: !canCreatePage,
      icon: CopyPlus,
      key: 'duplicate',
      label: t('pageList.duplicate'),
      onClick: async () => {
        try {
          await duplicate(id);
          await refresh();
          toast.success(t('pageEditor.duplicateSuccess'));
        } catch {
          toast.error(t('pageEditor.duplicateError'));
        }
      },
    },
    {
      icon: DownloadIcon,
      key: 'export',
      label: t('download', { ns: 'common' }),
      onClick: async () => {
        try {
          const markdown = fileType === HTML_DOCUMENT_FILE_TYPE ? undefined : getMarkdown?.();
          const page =
            markdown === undefined ? await documentService.getDocumentById(id) : undefined;
          if (markdown === undefined && !page) throw new Error('Page not found');
          const result =
            fileType === HTML_DOCUMENT_FILE_TYPE
              ? await exportHtmlDocument(page?.content ?? '', title)
              : await exportMarkdownFile(markdown ?? page?.content ?? '', title);
          if (result === 'downloaded') toast.success(t('pageEditor.exportSuccess'));
        } catch {
          toast.error(t('pageEditor.exportError'));
        }
      },
    },
    { type: 'divider' },
    {
      danger: true,
      icon: Trash2Icon,
      key: 'delete',
      label: t('delete', { ns: 'common' }),
      onClick: () =>
        confirmModal({
          content: t('pageEditor.deleteConfirm.content'),
          okButtonProps: { danger: true },
          okText: t('delete', { ns: 'common' }),
          onOk: async () => {
            const scope = documentDetailResource.scope.get();
            try {
              await remove(id);
              adoptDetail(id, null, scope);
              onDeleted?.();
              await refresh();
              toast.success(t('pageEditor.deleteSuccess'));
            } catch (error) {
              toast.error(t('pageEditor.deleteError'));
              throw error;
            }
          },
          title: t('pageEditor.deleteConfirm.title'),
        }),
    },
  );

  return actions;
};

interface SpacesPageActionsMenuProps {
  disabled?: boolean;
  inList?: boolean;
  items: DropdownItem[];
  title: string;
}

export const SpacesPageActionsMenu = ({
  disabled,
  inList,
  items,
  title,
}: SpacesPageActionsMenuProps) => {
  const { t } = useTranslation('file');
  const size = useHeaderActionSize(true);
  const label = t('libraries.actionsFor', { name: title });
  return (
    <DropdownMenu iconSpaceMode="group" items={items} placement="bottomRight">
      <ActionIcon
        aria-label={label}
        disabled={disabled}
        icon={EllipsisIcon}
        size={inList ? 'small' : size}
        title={label}
      />
    </DropdownMenu>
  );
};

export const SpacesDocumentActions = ({
  disabled,
  inList,
  ...page
}: SpacesPageActionsInput & { disabled?: boolean; inList?: boolean }) => {
  const items = useSpacesPageActions(page);
  return (
    <SpacesPageActionsMenu disabled={disabled} inList={inList} items={items} title={page.title} />
  );
};
