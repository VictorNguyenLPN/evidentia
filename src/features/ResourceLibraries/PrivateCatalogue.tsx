'use client';

import { stripFileNameIndex } from '@lobechat/utils/fileName';
import { fileSharePath } from '@lobechat/utils/fileShare';
import {
  Avatar,
  Button,
  Empty,
  Flexbox,
  Icon,
  SearchBar,
  Select,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsRoot,
  TabsTab,
  Tag,
  Text,
} from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { FileTextIcon, GlobeIcon, LockIcon } from 'lucide-react';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import { FileIcon } from '@/components/FileIcon';
import type { LiteTableColumn } from '@/components/LiteTable';
import { UserAvatar } from '@/components/UserAvatar';
import { FavoriteButton } from '@/features/Favorites';
import { useCheckTaskStatus } from '@/features/ResourceManager/components/Explorer/useCheckTaskStatus';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { isChunkingSupported } from '@/libs/document-loaders/loaderType';
import { useFileStore } from '@/store/file';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';
import type { ResourceItem } from '@/types/resource';

import { ManageFileActions } from './ManageFileActions';
import { driveCategories, driveCategory, scopedItemPath, spacesItemPath } from './paths';
import { privateCatalogueLayout } from './privateCatalogueLayout';
import { PrivateDocumentChunkingStatus } from './PrivateDocumentChunkingStatus';
import {
  getPrivateDocumentsListBreakpoint,
  privateDocumentActionColumn,
  privateDocumentColumns,
} from './privateDocumentColumns';
import { PrivateDocumentEmbeddingStatus } from './PrivateDocumentEmbeddingStatus';
import { SpacesDocumentActions } from './SpacesPageActions';
import { usePrivateDocuments } from './usePrivateDocuments';

const styles = stylex.create({
  icon: { display: 'flex', flexShrink: 0 },
  modeIndicator: { backgroundColor: cssVar.magenta9 },
  modeList: { boxShadow: 'none', gap: { default: 24, [media.sm]: 12 } },
  modeTab: {
    color: {
      'default': cssVar.colorTextSecondary,
      ':hover': cssVar.colorText,
      ':is([data-active]):not([data-disabled])': cssVar.magenta11,
    },
    minHeight: 40,
    paddingInline: 0,
  },
  title: {
    alignItems: 'center',
    color: cssVar.colorText,
    display: 'inline-flex',
    fontWeight: 500,
    gap: 8,
    maxWidth: '100%',
    minWidth: 0,
    overflowWrap: 'anywhere',
    textDecoration: { 'default': 'none', ':hover': 'underline' },
  },
  hiddenLabel: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});

interface PrivateCatalogueProps {
  actions: ReactNode;
  canEdit: boolean;
  label: string;
}

export const PrivateCatalogue = ({ actions, canEdit, label }: PrivateCatalogueProps) => {
  const { t, i18n } = useTranslation(['file', 'common', 'fileShare']);
  const mobile = useIsMobileWeb();
  const userId = useUserStore(userProfileSelectors.userId);
  const { workspaceSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'shared' ? 'shared' : 'mine';
  const shared = view === 'shared';
  const input = params.get('q') ?? '';
  const category = driveCategory(params.get('type'));
  const query = useDebounce(input.trim(), { wait: 250 });
  const loadMore = useFileStore((s) => s.loadMoreResources);
  const { documents, error, hasMore, isLoading, isLoadingMore, loadMoreError, revalidate } =
    usePrivateDocuments(query, category, view);
  useCheckTaskStatus(documents);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' });
  const updated = (row: ResourceItem) => date.format(new Date(row.updatedAt));
  const kind = (row: ResourceItem) => (row.sourceType === 'file' ? t('tab.files') : t('tab.pages'));
  const supportsChunking = (row: ResourceItem) =>
    !row.shareId &&
    row.sourceType === 'file' &&
    isChunkingSupported({ fileType: row.fileType, name: row.name });
  const showIndexing = !shared && (documents?.some(supportsChunking) ?? true);
  const canManageDocuments = !shared && canEdit;
  const updateQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };
  const filtered = !!(input || category);
  const emptyLabel = filtered
    ? t('libraries.noMatches')
    : shared
      ? t('libraries.sharedWithMeEmpty')
      : t('libraries.privateEmpty');
  const empty = (
    <Empty
      description={emptyLabel}
      icon={FileTextIcon}
      action={
        filtered && (
          <Button
            onClick={() => {
              const next = new URLSearchParams(params);
              next.delete('q');
              next.delete('type');
              setParams(next, { replace: true });
            }}
          >
            {t('sharedLegal.clearFilters')}
          </Button>
        )
      }
    />
  );
  const {
    chunking: chunkingColumn,
    embedding: embeddingColumn,
    owner: ownerColumn,
    permission: permissionColumn,
    title: titleColumn,
    type: typeColumn,
    updated: updatedColumn,
  } = privateDocumentColumns;
  const actionColumn = privateDocumentActionColumn(canManageDocuments);
  const columns: LiteTableColumn<ResourceItem>[] = [
    {
      ...titleColumn,
      render: (row) => {
        const isFile = row.sourceType === 'file';
        const isPublic = row.personalVisibility === 'public';
        const visibility = t(isPublic ? 'popover.permissionPublic' : 'popover.permissionPrivate', {
          ns: 'fileShare',
        });
        const target = new URLSearchParams(params);
        target.set('item', isFile ? (row.fileId ?? row.id) : row.id);
        return (
          <Flexbox horizontal align={'center'} gap={6}>
            <Link
              reloadDocument={!!row.shareId}
              to={row.shareId ? fileSharePath(row.shareId) : `?${target}`}
              {...stylex.props(styles.title)}
            >
              <span aria-hidden {...stylex.props(styles.icon)}>
                {isFile ? (
                  <FileIcon
                    fileName={stripFileNameIndex(row.name)}
                    fileType={row.fileType}
                    size={20}
                  />
                ) : typeof row.metadata?.emoji === 'string' && row.metadata.emoji ? (
                  <Avatar avatar={row.metadata.emoji} size={20} />
                ) : (
                  <Icon icon={FileTextIcon} size={20} />
                )}
              </span>
              <span>{row.name || t('pageList.untitled')}</span>
            </Link>
            {row.personalVisibility && (
              <span
                aria-label={visibility}
                role={'img'}
                title={visibility}
                {...stylex.props(styles.icon)}
              >
                <Icon
                  aria-hidden
                  color={cssVar.colorTextTertiary}
                  icon={isPublic ? GlobeIcon : LockIcon}
                  size={14}
                />
              </span>
            )}
          </Flexbox>
        );
      },
      title: t(titleColumn.titleKey),
    },
    { ...typeColumn, render: kind, title: t(typeColumn.titleKey) },
    ...(shared
      ? [
          {
            ...ownerColumn,
            listLabel: t(ownerColumn.titleKey),
            title: t(ownerColumn.titleKey),
            render: ({ uploader }: ResourceItem) => {
              const name =
                uploader?.fullName ||
                uploader?.username ||
                t('userPanel.anonymousNickName', { ns: 'common' });
              return (
                <Flexbox
                  horizontal
                  align={'center'}
                  gap={8}
                  style={{ minWidth: 0, maxWidth: '100%' }}
                >
                  <UserAvatar
                    aria-hidden
                    avatar={uploader?.avatar}
                    name={name}
                    shape={'circle'}
                    size={24}
                  />
                  <Text ellipsis title={name}>
                    {name}
                  </Text>
                </Flexbox>
              );
            },
          },
          {
            ...permissionColumn,
            listLabel: t(permissionColumn.titleKey),
            render: (row: ResourceItem) => (
              <Tag>
                {t(
                  canEdit && userId && row.userId === userId
                    ? 'libraries.permission.full'
                    : row.personalAccess === 'edit'
                      ? 'libraries.permission.editor'
                      : 'libraries.permission.readOnly',
                )}
              </Tag>
            ),
            title: t(permissionColumn.titleKey),
          },
        ]
      : []),
    { ...updatedColumn, render: updated, title: t(updatedColumn.titleKey) },
    ...(showIndexing
      ? [
          {
            ...chunkingColumn,
            listLabel: t(chunkingColumn.titleKey),
            render: (row: ResourceItem) =>
              supportsChunking(row) ? (
                <PrivateDocumentChunkingStatus canEdit={canEdit} row={row} />
              ) : null,
            title: t(chunkingColumn.titleKey),
          },
          {
            ...embeddingColumn,
            listLabel: t(embeddingColumn.titleKey),
            render: (row: ResourceItem) =>
              supportsChunking(row) ? (
                <PrivateDocumentEmbeddingStatus canEdit={canEdit} row={row} />
              ) : null,
            title: t(embeddingColumn.titleKey),
          },
        ]
      : []),
    {
      ...actionColumn,
      title: t(actionColumn.titleKey),
      render: (row) => {
        const type = row.sourceType === 'file' ? 'file' : 'page';
        const id = type === 'file' ? (row.fileId ?? row.id) : row.id;
        const path = row.shareId
          ? fileSharePath(row.shareId)
          : workspaceSlug
            ? scopedItemPath(type, id)
            : spacesItemPath(id);
        const canManage =
          canManageDocuments && !row.shareId && (!row.userId || row.userId === userId);
        return (
          <Flexbox horizontal align="center" gap={2}>
            <FavoriteButton
              outdent
              enableHotkey={false}
              path={path}
              size="small"
              snapshotReady={!row._optimistic?.isPending}
              targetId={id}
              title={row.name.trim() || t('pageList.untitled')}
              type={type}
              icon={
                type === 'page' && typeof row.metadata?.emoji === 'string'
                  ? row.metadata.emoji
                  : undefined
              }
            />
            {type === 'file' && canManage && <ManageFileActions row={row} />}
            {type === 'page' && !row.shareId && (
              <SpacesDocumentActions
                inList
                canManage={canManage}
                canRename={canManage || (canEdit && row.personalAccess === 'edit')}
                disabled={row._optimistic?.isPending}
                fileType={row.fileType}
                id={id}
                path={path}
                title={row.name.trim() || t('pageList.untitled')}
              />
            )}
          </Flexbox>
        );
      },
    },
  ];
  const listProps = {
    columns,
    compactAt: getPrivateDocumentsListBreakpoint(canManageDocuments),
    empty,
    label,
    mobile,
    mobileMetadata: (row: ResourceItem) => `${kind(row)} · ${updated(row)}`,
  };

  return (
    <Flexbox>
      <TabsRoot
        value={view}
        variant={'square'}
        onValueChange={(value) => {
          const next = new URLSearchParams(params);
          if (value === 'shared') next.set('view', value);
          else next.delete('view');
          setParams(next);
        }}
      >
        <div {...stylex.props(privateCatalogueLayout.modeBar)}>
          <TabsList aria-label={label} {...stylex.props(styles.modeList)}>
            <TabsIndicator {...stylex.props(styles.modeIndicator)} />
            <TabsTab value={'mine'} {...stylex.props(styles.modeTab)}>
              {t('libraries.myDocuments')}
            </TabsTab>
            <TabsTab value={'shared'} {...stylex.props(styles.modeTab)}>
              {t('libraries.sharedWithMe')}
            </TabsTab>
          </TabsList>
          {!shared && actions}
        </div>
        <TabsPanel value={view}>
          <Flexbox {...stylex.props(privateCatalogueLayout.panel)}>
            <div {...stylex.props(privateCatalogueLayout.toolbar)}>
              <SearchBar
                {...stylex.props(privateCatalogueLayout.search)}
                allowClear
                aria-label={t('libraries.searchPrivate')}
                enableShortKey={false}
                value={input}
                placeholder={
                  mobile ? t('tab.search', { ns: 'common' }) : t('libraries.searchPrivate')
                }
                onChange={(event) => updateQuery(event.target.value)}
              />
              <Select
                classNames={{ label: stylex.props(styles.hiddenLabel).className }}
                label={t('libraries.documentType')}
                value={category ?? 'all'}
                options={[
                  { label: t('sharedLegal.allTypes'), value: 'all' },
                  ...driveCategories.map((value) => ({ label: t(`tab.${value}`), value })),
                ]}
                onChange={(value) => {
                  setParams((current) => {
                    const next = new URLSearchParams(current);
                    if (typeof value !== 'string' || value === 'all') next.delete('type');
                    else next.set('type', value);
                    return next;
                  });
                }}
              />
            </div>
            <AsyncBoundary
              data={documents}
              error={error}
              isLoading={isLoading}
              loading={<DocumentList loading {...listProps} />}
              onRetry={revalidate}
            >
              {!!error && <AsyncError error={error} variant={'inline'} onRetry={revalidate} />}
              <DocumentList {...listProps} documents={documents} empty={hasMore ? null : empty} />
              {loadMoreError ? (
                <AsyncError error={loadMoreError} variant={'inline'} onRetry={loadMore} />
              ) : (
                hasMore && (
                  <Flexbox align={'flex-end'}>
                    <Button loading={isLoadingMore} onClick={loadMore}>
                      {t('loadMore')}
                    </Button>
                  </Flexbox>
                )
              )}
            </AsyncBoundary>
          </Flexbox>
        </TabsPanel>
      </TabsRoot>
    </Flexbox>
  );
};
