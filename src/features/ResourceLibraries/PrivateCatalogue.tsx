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
  Segmented,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsRoot,
  TabsTab,
  Tag,
  Text,
} from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { FileTextIcon, GlobeIcon, LockIcon } from 'lucide-react';
import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import { FileIcon } from '@/components/FileIcon';
import type { LiteTableColumn } from '@/components/LiteTable';
import { UserAvatar } from '@/components/UserAvatar';
import { useCheckTaskStatus } from '@/features/ResourceManager/components/Explorer/useCheckTaskStatus';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { isChunkingSupported } from '@/libs/document-loaders/loaderType';
import { useFileStore } from '@/store/file';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';
import type { ResourceItem } from '@/types/resource';

import { ManageDocumentActions } from './ManageDocumentActions';
import { driveCategories, driveCategory } from './paths';
import { privateCatalogueLayout } from './privateCatalogueLayout';
import { PrivateDocumentChunkingStatus } from './PrivateDocumentChunkingStatus';
import {
  getPrivateDocumentsListBreakpoint,
  privateDocumentColumns,
} from './privateDocumentColumns';
import { PrivateDocumentEmbeddingStatus } from './PrivateDocumentEmbeddingStatus';
import { usePrivateDocuments } from './usePrivateDocuments';

const styles = stylex.create({
  icon: { display: 'flex', flexShrink: 0 },
  modeIndicator: { backgroundColor: cssVar.magenta9 },
  modeList: { boxShadow: 'none', gap: 24 },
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
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'mine' ? 'mine' : 'shared';
  const input = params.get('q') ?? '';
  const category = driveCategory(params.get('type'));
  const filter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const track = filter.current;
    const selected = track?.querySelector('[aria-pressed="true"]');
    if (!track || !selected) return;

    const { left, right } = track.getBoundingClientRect();
    const active = selected.getBoundingClientRect();
    if (active.left < left) track.scrollBy({ left: active.left - left });
    else if (active.right > right) track.scrollBy({ left: active.right - right });
  }, [category]);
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
  const updateQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };
  const emptyLabel =
    query || category
      ? t('libraries.noMatches')
      : view === 'shared'
        ? t('libraries.sharedWithMeEmpty')
        : t('docs.home.empty.recent');
  const empty = (
    <Empty
      description={emptyLabel}
      icon={LockIcon}
      action={
        query && <Button onClick={() => updateQuery('')}>{t('sharedLegal.clearFilters')}</Button>
      }
    />
  );
  const {
    actions: actionColumn,
    chunking: chunkingColumn,
    embedding: embeddingColumn,
    owner: ownerColumn,
    permission: permissionColumn,
    title: titleColumn,
    type: typeColumn,
    updated: updatedColumn,
  } = privateDocumentColumns;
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
                  color={isPublic ? cssVar.colorTextTertiary : cssVar.colorError}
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
    {
      ...ownerColumn,
      listLabel: t(ownerColumn.titleKey),
      title: t(ownerColumn.titleKey),
      render: ({ uploader }) => {
        const name =
          uploader?.fullName ||
          uploader?.username ||
          t('userPanel.anonymousNickName', { ns: 'common' });
        return (
          <Flexbox horizontal align={'center'} gap={8} style={{ minWidth: 0, maxWidth: '100%' }}>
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
      render: (row) => (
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
    { ...updatedColumn, render: updated, title: t(updatedColumn.titleKey) },
    {
      ...chunkingColumn,
      listLabel: t(chunkingColumn.titleKey),
      render: (row) =>
        supportsChunking(row) ? (
          <PrivateDocumentChunkingStatus canEdit={canEdit} row={row} />
        ) : null,
      title: t(chunkingColumn.titleKey),
    },
    {
      ...embeddingColumn,
      listLabel: t(embeddingColumn.titleKey),
      render: (row) =>
        supportsChunking(row) ? (
          <PrivateDocumentEmbeddingStatus canEdit={canEdit} row={row} />
        ) : null,
      title: t(embeddingColumn.titleKey),
    },
    ...(canEdit
      ? [
          {
            ...actionColumn,
            render: (row: ResourceItem) =>
              row.shareId || (row.userId && row.userId !== userId) ? null : (
                <ManageDocumentActions row={row} />
              ),
            title: t(actionColumn.titleKey),
          },
        ]
      : []),
  ];
  const listProps = {
    columns,
    compactAt: getPrivateDocumentsListBreakpoint(canEdit),
    empty,
    label,
    mobile,
    mobileMetadata: (row: ResourceItem) => `${kind(row)} · ${updated(row)}`,
  };

  return (
    <Flexbox gap={16} {...stylex.props(privateCatalogueLayout.container)}>
      <div {...stylex.props(privateCatalogueLayout.toolbar)}>
        <SearchBar
          {...stylex.props(privateCatalogueLayout.search)}
          allowClear
          aria-label={t('libraries.searchPrivate')}
          enableShortKey={false}
          placeholder={mobile ? t('tab.search', { ns: 'common' }) : t('libraries.searchPrivate')}
          value={input}
          onChange={(event) => updateQuery(event.target.value)}
        />
        <div
          aria-label={t('libraries.documentType')}
          ref={filter}
          role={'group'}
          {...stylex.props(privateCatalogueLayout.filter)}
        >
          <Segmented
            size={'small'}
            value={category ?? 'all'}
            options={[
              { label: t('tab.all'), value: 'all' },
              ...driveCategories.map((value) => ({ label: t(`tab.${value}`), value })),
            ]}
            onChange={(value) => {
              setParams((current) => {
                const next = new URLSearchParams(current);
                if (value === 'all') next.delete('type');
                else next.set('type', value);
                return next;
              });
            }}
          />
        </div>
        {actions}
      </div>
      <TabsRoot
        value={view}
        variant={'square'}
        onValueChange={(value) => {
          const next = new URLSearchParams(params);
          if (value === 'mine') next.set('view', value);
          else next.delete('view');
          setParams(next);
        }}
      >
        <TabsList aria-label={label} {...stylex.props(styles.modeList)}>
          <TabsIndicator {...stylex.props(styles.modeIndicator)} />
          <TabsTab value={'mine'} {...stylex.props(styles.modeTab)}>
            {t('libraries.myDocuments')}
          </TabsTab>
          <TabsTab value={'shared'} {...stylex.props(styles.modeTab)}>
            {t('libraries.sharedWithMe')}
          </TabsTab>
        </TabsList>
        <TabsPanel value={view}>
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
        </TabsPanel>
      </TabsRoot>
    </Flexbox>
  );
};
