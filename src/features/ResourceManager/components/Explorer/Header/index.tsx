'use client';

import { ActionIcon, confirmModal, cssVar, Flexbox, toast } from '@lobehub/ui';
import { BookMinusIcon, FileBoxIcon, Trash2Icon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { useFileBatchTransferActions } from '@/business/client/hooks/useFileBatchTransferActions';
import { NavHeader } from '@/features/NavHeader';
import { useResourceManagerStore } from '@/features/ResourceManager/store';
import { getExplorerSelectedCount } from '@/features/ResourceManager/store/selectors';
import { openWorkspaceDeleteAllModal } from '@/features/WorkspaceDeleteAllModal';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { usePermission } from '@/hooks/usePermission';
import { useFileStore } from '@/store/file';
import { useHeaderActionSize } from '@/styles/density';

import { AddButton } from '../../Header/AddButton';
import { BatchActionsDropdown } from '../ToolBar/BatchActionsDropdown';
import { MobileExplorerOptions } from '../ToolBar/MobileExplorerOptions';
import { SortDropdown } from '../ToolBar/SortDropdown';
import { SourceFilter } from '../ToolBar/SourceFilter';
import { ViewSwitcher } from '../ToolBar/ViewSwitcher';
import { Breadcrumb } from './Breadcrumb';
import { DriveCategoryTabs } from './DriveCategoryTabs';
import { SearchInput } from './SearchInput';

/**
 * Toolbar for the resource explorer
 */
const Header = memo(() => {
  const { t } = useTranslation(['components', 'common', 'file', 'knowledgeBase']);
  const headerActionSize = useHeaderActionSize(true);

  const activeWorkspaceId = useActiveWorkspaceId();

  // Get state and actions from store
  const [
    libraryId,
    category,
    onActionClick,
    selectAllState,
    selectFileIds,
    selectionTotal,
    viewMode,
  ] = useResourceManagerStore((s) => [
    s.libraryId,
    s.category,
    s.onActionClick,
    s.selectAllState,
    s.selectedFileIds,
    s.selectionTotal,
    s.viewMode,
  ]);
  const { allowed: canEditResources, reason } = usePermission('edit_own_content');
  const isMobile = useIsMobile();
  const mobileWeb = useIsMobileWeb();
  const total = useFileStore((s) => s.total);
  const selectCount = getExplorerSelectedCount({
    selectAllState,
    selectedIds: selectFileIds,
    total: selectionTotal ?? total,
  });
  const hasSelected = selectAllState === 'all' || selectCount > 0;
  const isWorkspaceDeleteAll = !!activeWorkspaceId && selectAllState === 'all';
  const batchTransferActions = useFileBatchTransferActions(selectCount);

  // Outside a library the explorer is the drive: its header switches file types
  const leftContent = hasSelected ? (
    <Flexbox horizontal align={'center'} gap={8} style={{ marginLeft: 0 }}>
      {libraryId ? (
        <ActionIcon
          disabled={!canEditResources}
          icon={BookMinusIcon}
          size={headerActionSize}
          title={canEditResources ? t('FileManager.actions.removeFromLibrary') : reason}
          onClick={() => {
            if (!canEditResources) return;
            confirmModal({
              cancelText: t('cancel', { ns: 'common' }),
              content: t('FileManager.actions.confirmRemoveFromLibrary', {
                count: selectCount,
              }),
              okButtonProps: {
                danger: true,
              },
              okText: t('FileManager.actions.removeFromLibrary'),
              onOk: async () => {
                await onActionClick('removeFromKnowledgeBase');
                toast.success(t('FileManager.actions.removeFromLibrarySuccess'));
              },
              title: t('FileManager.actions.removeFromLibrary'),
            });
          }}
        />
      ) : null}

      <ActionIcon
        disabled={!canEditResources}
        icon={FileBoxIcon}
        size={headerActionSize}
        title={canEditResources ? t('FileManager.actions.batchChunking') : reason}
        onClick={async () => {
          if (!canEditResources) return;
          await onActionClick('batchChunking');
        }}
      />

      {batchTransferActions?.map((action) => (
        <ActionIcon
          disabled={!canEditResources}
          icon={action.icon}
          key={action.key}
          size={headerActionSize}
          title={canEditResources ? action.label : reason}
          onClick={() => {
            if (!canEditResources) return;
            action.onClick();
          }}
        />
      ))}

      <ActionIcon
        disabled={!canEditResources}
        icon={Trash2Icon}
        size={headerActionSize}
        title={
          canEditResources
            ? t(isWorkspaceDeleteAll ? 'FileManager.actions.deleteAll' : 'delete', {
                ns: isWorkspaceDeleteAll ? 'components' : 'common',
              })
            : reason
        }
        onClick={() => {
          if (!canEditResources) return;

          const handleDelete = async () => {
            await onActionClick('delete');
            toast.success(t('FileManager.actions.deleteSuccess'));
          };

          if (isWorkspaceDeleteAll) {
            openWorkspaceDeleteAllModal({
              acknowledgeText: t('FileManager.actions.confirmDeleteAllWorkspaceAcknowledge'),
              cancelText: t('cancel', { ns: 'common' }),
              confirmText: t('FileManager.actions.deleteAll'),
              description: t('FileManager.actions.confirmDeleteAllWorkspaceFiles'),
              onConfirm: handleDelete,
              title: t('FileManager.actions.deleteAll'),
            });
            return;
          }

          confirmModal({
            cancelText: t('cancel', { ns: 'common' }),
            content: t(
              selectAllState === 'all'
                ? 'FileManager.actions.confirmDeleteAllFiles'
                : 'FileManager.actions.confirmDeleteMultiFiles',
              { count: selectCount },
            ),
            okButtonProps: {
              danger: true,
            },
            okText: t('delete', { ns: 'common' }),
            onOk: async () => {
              await handleDelete();
            },
            title: t('delete', { ns: 'common' }),
          });
        }}
      />
    </Flexbox>
  ) : !libraryId ? (
    <Flexbox style={{ marginLeft: 4, minWidth: 0 }}>
      <DriveCategoryTabs />
    </Flexbox>
  ) : (
    <Flexbox horizontal align={'center'} gap={4} style={{ marginLeft: 8 }}>
      <Breadcrumb category={category} knowledgeBaseId={libraryId} />
    </Flexbox>
  );

  const divider = `1px solid ${cssVar.colorBorderSecondary}`;
  const tools = (
    <>
      {/* Grid view already places the source filter on its item-count row. */}
      {viewMode === 'list' && <SourceFilter />}
      <SortDropdown />
      <BatchActionsDropdown selectCount={selectCount} onActionClick={onActionClick} />
      <ViewSwitcher />
    </>
  );

  if (mobileWeb)
    return (
      <>
        <NavHeader
          right={
            <>
              {hasSelected || libraryId ? (
                <BatchActionsDropdown selectCount={selectCount} onActionClick={onActionClick} />
              ) : null}
              {!hasSelected && (
                <>
                  <SearchInput />
                  <MobileExplorerOptions />
                  <AddButton iconOnly />
                </>
              )}
            </>
          }
        />
        {!hasSelected && (
          <Flexbox style={{ borderBlockEnd: divider }}>
            <Flexbox paddingInline={8} style={{ overflowX: 'auto', whiteSpace: 'nowrap' }}>
              {leftContent}
            </Flexbox>
          </Flexbox>
        )}
      </>
    );

  return (
    <NavHeader
      left={leftContent}
      style={{ borderBlockEnd: divider }}
      right={
        <>
          <SearchInput />
          {tools}
          <Flexbox style={{ marginInlineStart: isMobile ? 4 : 8 }}>
            <AddButton iconOnly={isMobile} />
          </Flexbox>
        </>
      }
    />
  );
});

export { Header };
