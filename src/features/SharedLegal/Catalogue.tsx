import {
  Button,
  DropdownMenu,
  Empty,
  Flexbox,
  Icon,
  Pagination,
  SearchBar,
  Segmented,
  Select,
} from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  BookOpenIcon,
  ChevronDownIcon,
  Columns3Icon,
  Grid3x3Icon,
  ListIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import { SHARED_LEGAL_PATH } from '@/features/ResourceLibraries/paths';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useLocalStorageState } from '@/hooks/useLocalStorageState';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/slices/auth/selectors';
import { densityTokens } from '@/styles/density.stylex';
import { sx } from '@/styles/sx';
import type { SharedLegalDocumentSummary } from '@/types/legalDocument';

import {
  catalogueGridPageSize,
  type CatalogueQuery,
  catalogueView,
  changeCatalogueQuery,
  LEGAL_GRID_COLUMNS,
  LEGAL_PAGE_SIZE,
  LEGAL_SORTS,
  normalizeLegalDisplay,
  readCatalogueQuery,
  resetCatalogueQuery,
} from './catalogue';
import { catalogueLayout, getCatalogueGridStyle, legalDocumentColumns } from './catalogueLayout';
import {
  CatalogueGridSkeleton,
  CatalogueOverviewSkeleton,
  CatalogueResultsSkeleton,
} from './CatalogueSkeleton';
import { DocumentEmbeddingStatus } from './DocumentEmbeddingStatus';
import { DocumentStatusDonut } from './DocumentStatusDonut';

const mobileMetadata = ({ issueDate, effectStatus }: SharedLegalDocumentSummary) =>
  [issueDate, effectStatus].filter(Boolean).join(' · ');

const styles = stylex.create({
  card: {
    display: 'flex',
    flexDirection: 'column',
    gap: densityTokens['--lobe-density-gap'],
    minWidth: 0,
    paddingBlock: densityTokens['--lobe-density-content-gap'],
    paddingInline: densityTokens['--lobe-density-card-padding'],
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: {
      'default': cssVar.colorBorderSecondary,
      ':hover': cssVar.colorPrimaryBorderHover,
    },
    borderRadius: cssVar.borderRadiusLG,
    color: cssVar.colorText,
    backgroundColor: { 'default': cssVar.colorBgContainer, ':hover': cssVar.colorPrimaryBg },
    outlineWidth: { 'default': null, ':focus-visible': 2 },
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineColor: { 'default': null, ':focus-visible': cssVar.colorPrimary },
    outlineOffset: { 'default': null, ':focus-visible': 2 },
  },
  documentType: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    color: cssVar.colorPrimaryText,
    fontSize: 12,
    lineHeight: 1.4,
  },
  cardTitle: {
    margin: 0,
    fontSize: densityTokens['--lobe-density-page-title-font-size'],
    fontWeight: 600,
    lineHeight: 1.4,
    WebkitLineClamp: 3,
  },
  cardMeta: {
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr)',
    columnGap: densityTokens['--lobe-density-content-gap'],
    rowGap: 6,
    margin: 0,
    marginBlockStart: 'auto',
    fontSize: densityTokens['--lobe-density-font-size'],
    lineHeight: 1.4,
  },
  label: { color: cssVar.colorTextSecondary },
  value: {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: 1,
    overflow: 'hidden',
    margin: 0,
    textAlign: 'end',
    overflowWrap: 'anywhere',
  },
  identityValue: { WebkitLineClamp: 2 },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    minWidth: 0,
    fontSize: densityTokens['--lobe-density-font-size'],
    color: cssVar.colorTextSecondary,
  },
  title: {
    color: cssVar.colorText,
    fontWeight: 500,
    lineHeight: 1.5,
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: { default: 2, [media.sm]: 3 },
    overflow: 'hidden',
    overflowWrap: 'anywhere',
    borderRadius: cssVar.borderRadiusSM,
    outlineWidth: { 'default': null, ':focus-visible': 2 },
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineColor: { 'default': null, ':focus-visible': cssVar.colorPrimary },
    outlineOffset: { 'default': null, ':focus-visible': 2 },
  },
  control: { width: '100%', height: densityTokens['--lobe-density-control-height'] },
  empty: { paddingBlock: 48 },
  spaced: { marginBlockStart: densityTokens['--lobe-density-section-gap'] },
});

const CatalogueContent = ({ userId }: { userId: string }) => {
  const { t } = useTranslation('file');
  const mobile = useIsMobileWeb();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const sync = legalDocumentActions.useFetchList();
  const documents = useLegalDocumentStore(legalDocumentSelectors.list);
  const workspaceSlug = useActiveWorkspaceSlug();
  const [params, setParams] = useSearchParams();
  const [savedDisplay, setSavedDisplay] = useLocalStorageState<unknown>(
    `shared-legal-display:${userId}`,
    undefined,
  );
  const display = normalizeLegalDisplay(savedDisplay);
  const savedQuery = readCatalogueQuery(params, display.view);
  const query = mobile ? { ...savedQuery, view: 'list' as const } : savedQuery;
  const filtersActive = !!(query.type || query.status || query.sort !== 'issued-desc');
  const rootRef = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<HTMLDivElement | null>(null);
  const [gridPageSize, setGridPageSize] = useState(LEGAL_PAGE_SIZE);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const viewport = root?.parentElement;
    if (mobile || !root || !grid || !viewport || typeof ResizeObserver === 'undefined') return;

    const measure = () => {
      const style = getComputedStyle(grid);
      const rowHeight = Number.parseFloat(style.gridAutoRows);
      if (!viewport.clientHeight || !rowHeight) return;
      const gap = Number.parseFloat(style.rowGap) || 0;
      const columns = style.gridTemplateColumns.split(' ').length;
      const top = grid.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
      const padding = Number.parseFloat(getComputedStyle(root).paddingBlockEnd);
      // Reserve the pager's control and gap even when the last page has few cards.
      const height = viewport.clientHeight - viewport.scrollTop - top - padding - gap - 36;
      setGridPageSize(catalogueGridPageSize(height, rowHeight, gap, columns));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [grid, display.columns, mobile]);
  const pageSize = !mobile && query.view === 'grid' ? gridPageSize : LEGAL_PAGE_SIZE;
  const gridStyle = getCatalogueGridStyle(display.columns);
  const view = catalogueView(documents ?? [], query, pageSize);
  const update = (patch: Partial<CatalogueQuery>) =>
    setParams(changeCatalogueQuery(params, patch), { replace: true });
  const clear = () => setParams(resetCatalogueQuery(params), { replace: true });
  const filterOptions = (field: 'documentType' | 'effectStatus', all: string) => [
    { value: 'all', label: all },
    ...Array.from(new Set((documents ?? []).map((doc) => doc[field] ?? 'unknown')))
      .sort((a, b) => a.localeCompare(b, 'vi'))
      .map((value) => ({ value, label: value === 'unknown' ? t('sharedLegal.unknown') : value })),
  ];
  const documentPath = (doc: SharedLegalDocumentSummary) =>
    buildWorkspaceAwarePath(
      `${SHARED_LEGAL_PATH}/${encodeURIComponent(doc.id)}${params.size ? `?${params}` : ''}`,
      workspaceSlug,
    );
  const pageRows = view.rows.slice(Math.max(0, view.from - 1), view.to);
  const canClearFromEmpty = !!(
    documents?.length &&
    !view.rows.length &&
    (query.q || filtersActive)
  );
  const empty = (
    <Empty
      {...stylex.props(styles.empty)}
      action={canClearFromEmpty && <Button onClick={clear}>{t('sharedLegal.clearFilters')}</Button>}
      description={t(documents?.length ? 'sharedLegal.noMatches' : 'sharedLegal.empty')}
      icon={BookOpenIcon}
    />
  );
  const { date, identity, status, title } = legalDocumentColumns;
  const columns: LiteTableColumn<SharedLegalDocumentSummary>[] = [
    {
      ...title,
      title: t(title.titleKey),
      listSlot: 'title',
      render: (doc) => (
        <Link {...stylex.props(styles.title)} title={doc.title} to={documentPath(doc)}>
          {doc.title}
        </Link>
      ),
    },
    {
      ...identity,
      title: t(identity.titleKey),
      render: (doc) => doc.identity,
    },
    {
      ...date,
      title: t(date.titleKey),
      render: (doc) => doc.issueDate ?? '—',
    },
    {
      ...status,
      title: t(status.titleKey),
      render: (doc) => doc.effectStatus ?? '—',
    },
  ];
  const overview = !mobile && !!documents?.length && (
    <div {...stylex.props(catalogueLayout.overview)}>
      <DocumentStatusDonut documents={documents} />
      <DocumentEmbeddingStatus />
    </div>
  );
  return (
    <div ref={rootRef} {...stylex.props(catalogueLayout.root)}>
      <Flexbox gap={16}>
        {overview || (!mobile && !documents && !sync.error && <CatalogueOverviewSkeleton />)}
        <div {...stylex.props(catalogueLayout.toolbar)}>
          <SearchBar
            allowClear
            aria-label={t('sharedLegal.search')}
            {...stylex.props(catalogueLayout.search, mobile && catalogueLayout.searchMobile)}
            enableShortKey={false}
            placeholder={t('sharedLegal.search')}
            value={query.q}
            onChange={(event) => update({ q: event.target.value })}
          />
          {mobile ? (
            <Button
              aria-expanded={filtersOpen}
              icon={SlidersHorizontalIcon}
              type={filtersActive ? 'default' : 'text'}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              {t('sharedLegal.filters')}
            </Button>
          ) : (
            <Flexbox horizontal align={'center'} gap={8} wrap={'wrap'}>
              {query.view === 'grid' && (
                <DropdownMenu
                  placement={'bottomRight'}
                  items={[
                    {
                      type: 'group',
                      label: t('sharedLegal.columns'),
                      children: LEGAL_GRID_COLUMNS.map((value) => ({
                        key: value,
                        type: 'checkbox',
                        closeOnClick: true,
                        checked: display.columns === value,
                        label:
                          value === 'auto'
                            ? t('sharedLegal.columns.auto')
                            : t('sharedLegal.columns.count', { count: Number(value) }),
                        onCheckedChange: () => setSavedDisplay({ ...display, columns: value }),
                      })),
                    },
                  ]}
                >
                  <Button aria-label={t('sharedLegal.columns')} icon={Columns3Icon} type={'text'}>
                    {display.columns === 'auto'
                      ? t('sharedLegal.columns.auto')
                      : t('sharedLegal.columns.count', { count: Number(display.columns) })}
                    <Icon icon={ChevronDownIcon} size={14} />
                  </Button>
                </DropdownMenu>
              )}
              <Segmented
                value={query.view}
                options={[
                  {
                    value: 'grid',
                    label: t('sharedLegal.view.grid'),
                    icon: <Icon icon={Grid3x3Icon} size={16} />,
                  },
                  {
                    value: 'list',
                    label: t('sharedLegal.view.list'),
                    icon: <Icon icon={ListIcon} size={16} />,
                  },
                ]}
                onChange={(value) => {
                  const view = value === 'grid' ? 'grid' : 'list';
                  setSavedDisplay({ ...display, view });
                  update({ view });
                }}
              />
            </Flexbox>
          )}
        </div>
        {(!mobile || filtersOpen) && (
          <div {...stylex.props(catalogueLayout.filters)}>
            <label {...stylex.props(styles.field)}>
              {t('sharedLegal.documentType')}
              <Select
                {...stylex.props(styles.control)}
                aria-label={t('sharedLegal.documentType')}
                options={filterOptions('documentType', t('sharedLegal.allTypes'))}
                value={query.type || 'all'}
                onChange={(value) =>
                  update({ type: typeof value === 'string' && value !== 'all' ? value : '' })
                }
              />
            </label>
            <label {...stylex.props(styles.field)}>
              {t('sharedLegal.status')}
              <Select
                {...stylex.props(styles.control)}
                aria-label={t('sharedLegal.status')}
                options={filterOptions('effectStatus', t('sharedLegal.allStatuses'))}
                value={query.status || 'all'}
                onChange={(value) =>
                  update({ status: typeof value === 'string' && value !== 'all' ? value : '' })
                }
              />
            </label>
            <label {...stylex.props(styles.field)}>
              {t('sharedLegal.sort')}
              <Select
                {...stylex.props(styles.control)}
                aria-label={t('sharedLegal.sort')}
                value={query.sort}
                options={LEGAL_SORTS.map((value) => ({
                  value,
                  label: t(`sharedLegal.sort.${value}`),
                }))}
                onChange={(value) =>
                  update({ sort: LEGAL_SORTS.find((sort) => sort === value) ?? 'issued-desc' })
                }
              />
            </label>
            <Button
              style={canClearFromEmpty ? { visibility: 'hidden' } : undefined}
              type={'text'}
              disabled={
                !query.q &&
                !query.type &&
                !query.status &&
                query.sort === 'issued-desc' &&
                query.page === 1
              }
              onClick={clear}
            >
              {t('sharedLegal.clearFilters')}
            </Button>
          </div>
        )}
      </Flexbox>
      <AsyncBoundary
        data={documents}
        error={sync.error}
        isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
        loading={
          <>
            <CatalogueResultsSkeleton />
            {query.view === 'grid' ? (
              <CatalogueGridSkeleton columns={display.columns} />
            ) : (
              <DocumentList
                loading
                columns={columns}
                empty={empty}
                label={t('sharedLegal.title')}
                mobile={mobile}
                mobileMetadata={mobileMetadata}
              />
            )}
          </>
        }
        onRetry={sync.revalidate}
      >
        {!!sync.error && (
          <AsyncError error={sync.error} variant={'inline'} onRetry={sync.revalidate} />
        )}
        <p aria-live={'polite'} {...stylex.props(catalogueLayout.result)}>
          {t('sharedLegal.results', { from: view.from, to: view.to, total: view.rows.length })}
        </p>
        {query.view === 'grid' ? (
          pageRows.length ? (
            <div ref={setGrid} {...sx(catalogueLayout.grid, gridStyle)}>
              {pageRows.map((doc) => (
                <Link
                  key={doc.id}
                  to={documentPath(doc)}
                  {...stylex.props(styles.card)}
                  aria-label={doc.title}
                >
                  {doc.documentType && (
                    <span {...stylex.props(styles.documentType)} title={doc.documentType}>
                      {doc.documentType}
                    </span>
                  )}
                  <h2 {...stylex.props(styles.title, styles.cardTitle)} title={doc.title}>
                    {doc.title}
                  </h2>
                  <dl {...stylex.props(styles.cardMeta)}>
                    {columns.slice(1).map((column) => {
                      const value = column.render(doc, 0);
                      return (
                        <Fragment key={column.key}>
                          <dt {...stylex.props(styles.label)}>{column.title}</dt>
                          <dd
                            {...stylex.props(
                              styles.value,
                              column.key === 'identity' && styles.identityValue,
                            )}
                            title={typeof value === 'string' ? value : undefined}
                          >
                            {value}
                          </dd>
                        </Fragment>
                      );
                    })}
                  </dl>
                </Link>
              ))}
            </div>
          ) : (
            empty
          )
        ) : (
          <DocumentList
            columns={columns}
            documents={pageRows}
            empty={empty}
            label={t('sharedLegal.title')}
            mobile={mobile}
            mobileMetadata={mobileMetadata}
          />
        )}
        {/* Count pages directly because the first list page is shorter. */}
        <Pagination
          {...stylex.props(styles.spaced)}
          hideOnSinglePage
          responsive
          showLessItems
          align={'end'}
          current={view.page}
          pageSize={1}
          showSizeChanger={false}
          total={view.pageCount}
          onChange={(page) => update({ page })}
        />
      </AsyncBoundary>
    </div>
  );
};

export const Catalogue = () => {
  const userId = useUserStore(userProfileSelectors.userId) ?? 'anonymous';
  return <CatalogueContent key={userId} userId={userId} />;
};
