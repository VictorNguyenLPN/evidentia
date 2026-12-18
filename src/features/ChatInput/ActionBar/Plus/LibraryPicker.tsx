import {
  MAX_TEXT_CONTEXT_ITEMS,
  MAX_TEXT_CONTEXT_TURN_CHARS,
  SHARED_LEGAL_MAX_QUERY_LENGTH,
} from '@lobechat/types';
import { stripFileNameIndex } from '@lobechat/utils/fileName';
import {
  Button,
  Empty,
  Flexbox,
  Pagination,
  SearchBar,
  Segmented,
  Select,
  useModalContext,
} from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { BookOpen, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { ModalBody } from '@/components/ModalLayout';
import { usePrivateDocuments } from '@/features/ResourceLibraries/usePrivateDocuments';
import { useFileStore } from '@/store/file';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import type { SharedLegalCatalogueInput } from '@/types/legalDocument';

import { type LibrarySource, readLibrarySource } from './readLibrarySource';

const styles = stylex.create({
  label: { minWidth: 0, overflowWrap: 'anywhere', whiteSpace: 'normal' },
  list: { minHeight: 160, maxHeight: 'min(46dvh, 440px)', overflowY: 'auto' },
  row: {
    color: cssVar.colorText,
    height: 'auto',
    justifyContent: 'flex-start',
    minHeight: 40,
    textAlign: 'start',
  },
});

interface SourceListProps {
  onSelect: (source: LibrarySource) => void;
  pendingId: string | undefined;
}

const SourceRow = ({
  id,
  label,
  onSelect,
  pendingId,
  source,
}: SourceListProps & { id: string; label?: string; source: LibrarySource }) => (
  <Button
    {...stylex.props(styles.row)}
    disabled={!!pendingId && pendingId !== id}
    icon={source.kind === 'law' ? BookOpen : FileText}
    loading={pendingId === id}
    variant="ghost"
    onClick={() => onSelect(source)}
  >
    <span {...stylex.props(styles.label)}>{label ?? source.title}</span>
  </Button>
);

const SpacesList = (props: SourceListProps) => {
  const { t } = useTranslation(['file', 'chat']);
  const [keyword, setKeyword] = useState('');
  const [view, setView] = useState<'mine' | 'shared'>('mine');
  const query = useDebounce(keyword.trim(), { wait: 250 });
  const loadMore = useFileStore((s) => s.loadMoreResources);
  const { documents, error, hasMore, isLoading, isLoadingMore, loadMoreError, revalidate } =
    usePrivateDocuments(query, undefined, view);

  return (
    <Flexbox gap={8}>
      <SearchBar
        allowClear
        aria-label={t('chat:plus.librarySearch')}
        placeholder={t('chat:plus.librarySearch')}
        value={keyword}
        onInputChange={setKeyword}
      />
      <Select
        aria-label={t('chat:plus.library')}
        value={view}
        options={[
          { label: t('libraries.myDocuments'), value: 'mine' },
          { label: t('libraries.sharedWithMe'), value: 'shared' },
        ]}
        onChange={(value) => setView(value === 'shared' ? 'shared' : 'mine')}
      />
      <AsyncBoundary
        data={documents}
        error={error}
        isEmpty={documents?.length === 0}
        isLoading={isLoading}
        empty={
          <Empty
            description={t(
              query
                ? 'libraries.noMatches'
                : view === 'shared'
                  ? 'libraries.sharedWithMeEmpty'
                  : 'libraries.privateEmpty',
            )}
          />
        }
        onRetry={revalidate}
      >
        {!!error && <AsyncError error={error} variant="inline" onRetry={revalidate} />}
        <Flexbox {...stylex.props(styles.list)}>
          {documents?.map((item) => (
            <SourceRow
              {...props}
              id={item.id}
              key={item.id}
              source={{
                item,
                kind: 'spaces',
                title:
                  (item.sourceType === 'file' ? stripFileNameIndex(item.name) : item.name) ||
                  t('pageList.untitled'),
              }}
            />
          ))}
          {loadMoreError ? (
            <AsyncError error={loadMoreError} variant="inline" onRetry={loadMore} />
          ) : (
            hasMore && (
              <Button loading={isLoadingMore} variant="ghost" onClick={() => void loadMore()}>
                {t('loadMore')}
              </Button>
            )
          )}
        </Flexbox>
      </AsyncBoundary>
    </Flexbox>
  );
};

const LawsList = (props: SourceListProps) => {
  const { t } = useTranslation('file');
  const [search, setSearch] = useState({ keyword: '', page: 1 });
  const q = useDebounce(search.keyword.trim(), { wait: 250 });
  const input: SharedLegalCatalogueInput = {
    page: search.page,
    pageSize: 20,
    q,
    sort: 'issued-desc',
    status: '',
    type: '',
  };
  const { error, isValidating, revalidate } = legalDocumentActions.useCatalogue(input);
  const result = useLegalDocumentStore(legalDocumentSelectors.catalogue(input));

  return (
    <Flexbox gap={8}>
      <SearchBar
        allowClear
        aria-label={t('sharedLegal.search')}
        maxLength={SHARED_LEGAL_MAX_QUERY_LENGTH}
        placeholder={t('sharedLegal.search')}
        value={search.keyword}
        onInputChange={(keyword) => setSearch({ keyword, page: 1 })}
      />
      <AsyncBoundary
        data={result}
        empty={<Empty description={t(q ? 'sharedLegal.noMatches' : 'sharedLegal.empty')} />}
        error={error}
        isEmpty={result?.rows.length === 0}
        isLoading={!result && (!error || isValidating)}
        onRetry={revalidate}
      >
        {!!error && <AsyncError error={error} variant="inline" onRetry={revalidate} />}
        <Flexbox {...stylex.props(styles.list)}>
          {result?.rows.map(({ id, identity, title }) => (
            <SourceRow
              {...props}
              id={id}
              key={id}
              label={identity.trim() || title}
              source={{ id, kind: 'law', title: [identity, title].filter(Boolean).join(' · ') }}
            />
          ))}
        </Flexbox>
        {result && (
          <Pagination
            hideOnSinglePage
            responsive
            showLessItems
            align="end"
            current={result.page}
            pageSize={input.pageSize}
            showSizeChanger={false}
            total={result.total}
            onChange={(page) => setSearch((current) => ({ ...current, page }))}
          />
        )}
      </AsyncBoundary>
    </Flexbox>
  );
};

export const LibraryPicker = ({ contextKey }: { contextKey: string }) => {
  const { t } = useTranslation(['chat', 'common']);
  const { close } = useModalContext();
  const [tab, setTab] = useState<'spaces' | 'law'>('spaces');
  const [pendingId, setPendingId] = useState<string>();
  const [selectionError, setSelectionError] = useState<string>();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const select = async (source: LibrarySource) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setPendingId(source.kind === 'law' ? source.id : source.item.id);
    setSelectionError(undefined);

    try {
      const selection = await readLibrarySource(source, controller.signal);
      if (!selection) {
        setSelectionError(t('plus.libraryNoText'));
        return;
      }
      const fileStore = useFileStore.getState();
      const selected = (fileStore.chatContextSelectionsByContext[contextKey] ?? []).filter(
        (item) => item.source === 'text' && item.id !== selection.id,
      );
      const selectedChars = selected.reduce((total, item) => total + item.content.length, 0);
      const remaining = MAX_TEXT_CONTEXT_TURN_CHARS - selectedChars;
      if (remaining <= 0 || selected.length >= MAX_TEXT_CONTEXT_ITEMS) {
        setSelectionError(t('plus.libraryLimit'));
        return;
      }
      const truncated = selection.truncated || selection.content.length > remaining;
      fileStore.addChatContextSelection({
        contextKey,
        selection: {
          ...selection,
          content: selection.content.slice(0, remaining),
          ...(truncated && {
            label: t('plus.libraryPreview', { title: selection.label ?? source.title }),
            truncated: true,
          }),
        },
      });
      close();
    } catch {
      if (!controller.signal.aborted) setSelectionError(t('plus.libraryReadError'));
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPendingId(undefined);
    }
  };

  return (
    <ModalBody>
      <Segmented
        block
        disabled={!!pendingId}
        value={tab}
        options={[
          { label: t('common:navigation.privateLibrary'), value: 'spaces' },
          { label: t('common:navigation.sharedLegal'), value: 'law' },
        ]}
        onChange={(value) => {
          setTab(value === 'law' ? 'law' : 'spaces');
          setSelectionError(undefined);
        }}
      />
      {selectionError && <span role="alert">{selectionError}</span>}
      {tab === 'spaces' ? (
        <SpacesList pendingId={pendingId} onSelect={select} />
      ) : (
        <LawsList pendingId={pendingId} onSelect={select} />
      )}
    </ModalBody>
  );
};
