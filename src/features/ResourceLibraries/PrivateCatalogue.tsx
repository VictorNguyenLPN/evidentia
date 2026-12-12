'use client';

import { stripFileNameIndex } from '@lobechat/utils/fileName';
import { Avatar, Button, Empty, Flexbox, Icon, SearchBar, Select } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { FileTextIcon, LockIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import { FileIcon } from '@/components/FileIcon';
import type { LiteTableColumn } from '@/components/LiteTable';
import { useCheckTaskStatus } from '@/features/ResourceManager/components/Explorer/useCheckTaskStatus';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { isChunkingSupported } from '@/libs/document-loaders/loaderType';
import { useFileStore } from '@/store/file';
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
  const { t, i18n } = useTranslation(['file', 'common']);
  const mobile = useIsMobileWeb();
  const [params, setParams] = useSearchParams();
  const input = params.get('q') ?? '';
  const query = useDebounce(input.trim(), { wait: 250 });
  const loadMore = useFileStore((s) => s.loadMoreResources);
  const { documents, error, hasMore, isLoading, isLoadingMore, loadMoreError, revalidate } =
    usePrivateDocuments(query, driveCategory(params.get('type')));
  useCheckTaskStatus(documents);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' });
  const updated = (row: ResourceItem) => date.format(new Date(row.updatedAt));
  const kind = (row: ResourceItem) => (row.sourceType === 'file' ? t('tab.files') : t('tab.pages'));
  const supportsChunking = (row: ResourceItem) =>
    row.sourceType === 'file' && isChunkingSupported({ fileType: row.fileType, name: row.name });
  const updateQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };
  const empty = (
    <Empty
      description={t(query ? 'libraries.noMatches' : 'libraries.privateEmpty')}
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
    title: titleColumn,
    type: typeColumn,
    updated: updatedColumn,
  } = privateDocumentColumns;
  const columns: LiteTableColumn<ResourceItem>[] = [
    {
      ...titleColumn,
      render: (row) => {
        const isFile = row.sourceType === 'file';
        const target = new URLSearchParams(params);
        target.set('item', isFile ? (row.fileId ?? row.id) : row.id);
        return (
          <Link to={`?${target}`} {...stylex.props(styles.title)}>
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
        );
      },
      title: t(titleColumn.titleKey),
    },
    { ...typeColumn, render: kind, title: t(typeColumn.titleKey) },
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
            render: (row: ResourceItem) => <ManageDocumentActions row={row} />,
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
    <Flexbox gap={16}>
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
        <Select
          label={t('libraries.documentType')}
          value={driveCategory(params.get('type')) ?? 'all'}
          classNames={{
            field: stylex.props(privateCatalogueLayout.filter).className,
            label: stylex.props(privateCatalogueLayout.filterLabel).className,
          }}
          options={[
            { label: t('tab.all'), value: 'all' },
            ...driveCategories.map((value) => ({ label: t(`tab.${value}`), value })),
          ]}
          onChange={(value) => {
            const next = new URLSearchParams(params);
            const category = driveCategory(typeof value === 'string' ? value : null);
            if (category) next.set('type', category);
            else next.delete('type');
            setParams(next);
          }}
        />
        {actions}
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
  );
};
