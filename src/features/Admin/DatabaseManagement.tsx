import { formatSize } from '@lobechat/utils';
import { Button, Empty, Flexbox, Progress, SearchBar, Tabs, Tag, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import { catalogueLayout } from '@/features/SharedLegal/catalogueLayout';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useSingleton } from '@/hooks/useSingleton';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { adminActions } from '@/store/admin/action';
import { useAdminStore } from '@/store/admin/store';
import type {
  AdminDatabaseGraph,
  AdminDatabaseSnapshot,
  AdminDatabaseTableStats,
  AdminDatabaseVectorIndex,
  AdminGraphCheck,
  AdminLegalEmbeddingCoverage,
} from '@/types/adminDatabase';

import { AdminAccessError } from './AccessError';
import {
  databaseChartStyles,
  DatabaseStorageChart,
  PublicLawCoverageChart,
} from './DatabaseCharts';
import { PublicLawEmbeddingModels } from './PublicLawEmbeddingModels';
import { PublicLawIngestControl } from './PublicLawIngestControl';

type TableRow = AdminDatabaseTableStats & { id: string };
type VectorIndexRow = AdminDatabaseVectorIndex & { id: string };
type GraphRow = AdminDatabaseSnapshot['graphs'][number];
type CheckResult<T> = { checkedAt: Date; value: T };
type Operation = { state: 'pending' | 'done' } | { error: unknown; state: 'failed' };

export const DatabaseManagement = () => {
  const { i18n, t } = useTranslation('common');
  const viewerId = useOutletContext<string>();
  const mobile = useIsMobileWeb();
  const [params, setParams] = useSearchParams();
  const view = params.get('view');
  const tab = view === 'vector' || view === 'graph' || view === 'public-laws' ? view : 'postgres';
  const attentionOnly = params.get('indexes') === 'attention';
  const sync = adminActions.useFetchDatabase(viewerId);
  const snapshot = useAdminStore((state) => state.databases[viewerId]);
  const [search, setSearch] = useState('');
  const inFlight = useSingleton(() => new Set<string>());
  const [operations, setOperations] = useState<Partial<Record<string, Operation>>>({});
  const [graphChecks, setGraphChecks] = useState<
    Partial<Record<AdminDatabaseGraph, CheckResult<AdminGraphCheck>>>
  >({});
  const [coverage, setCoverage] = useState<CheckResult<AdminLegalEmbeddingCoverage>>();
  const { status } = normalizeAsyncError(sync.error);

  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const unavailable = t('admin.statusUnavailable');
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const formatCheckedAt = (time: Date | string) =>
    t('admin.checkedAt', { time: date.format(new Date(time)) });
  const listLayout = { compactAt: 720, mobile };
  const tables = snapshot?.tables ?? [];
  const tableByName = new Map(tables.map((table) => [table.name, table]));
  const indexes = snapshot?.vectorIndexes ?? [];
  const attentionCount = indexes.filter(({ ready }) => !ready).length;
  const coverageAvailable =
    snapshot?.vectorVersion &&
    tableByName.has('legal_documents') &&
    tableByName.has('legal_document_chunks') &&
    tableByName.has('legal_document_embeddings');

  const run = async (key: string, operation: () => Promise<void>) => {
    if (inFlight.has(key)) return;
    inFlight.add(key);
    setOperations((previous) => ({ ...previous, [key]: { state: 'pending' } }));
    try {
      await operation();
      setOperations((previous) => ({ ...previous, [key]: { state: 'done' } }));
    } catch (error) {
      setOperations((previous) => ({ ...previous, [key]: { error, state: 'failed' } }));
      const { status } = normalizeAsyncError(error);
      if (status === 401 || status === 403) await sync.revalidate();
    } finally {
      inFlight.delete(key);
    }
  };

  const changeIndexFilter = () =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (attentionOnly) next.delete('indexes');
      else next.set('indexes', 'attention');
      return next;
    });

  const operationError = (key: string) => {
    const operation = operations[key];
    return operation?.state === 'failed' ? (
      <AsyncError align="start" error={operation.error} variant="inline" />
    ) : null;
  };

  const tableColumns: LiteTableColumn<TableRow>[] = [
    {
      key: 'table',
      render: (row) => <Text weight={500}>{row.name}</Text>,
      title: t('admin.db.table'),
    },
    {
      key: 'size',
      render: (row) => formatSize(row.sizeBytes),
      title: t('admin.db.size'),
      width: 105,
    },
    {
      key: 'estimatedRows',
      render: (row) => number.format(row.estimatedRows),
      title: t('admin.db.estimatedRows'),
      width: 120,
    },
    {
      key: 'analyzedAt',
      listLabel: t('admin.db.lastAnalyzed'),
      listSlot: 'extra',
      render: (row) => (row.analyzedAt ? date.format(new Date(row.analyzedAt)) : unavailable),
      title: t('admin.db.lastAnalyzed'),
      width: 224,
    },
    {
      key: 'actions',
      listSlot: 'actions',
      render: (row) => (
        <Flexbox align="flex-start" gap={4}>
          {row.canAnalyze ? (
            <Button
              aria-label={t('admin.db.analyzeTable', { table: row.name })}
              loading={operations[row.name]?.state === 'pending'}
              size="small"
              variant="text"
              onClick={() => run(row.name, () => adminActions.analyzeTable(row.name))}
            >
              {t('admin.db.analyze')}
            </Button>
          ) : (
            <Text type="secondary">{t('admin.db.permissionRequired')}</Text>
          )}
          {operations[row.name]?.state === 'done' && (
            <Text aria-live="polite" fontSize={12} type="secondary">
              {t('admin.db.statisticsUpdated')}
            </Text>
          )}
          {operationError(row.name)}
        </Flexbox>
      ),
      title: t('admin.columns.actions'),
      width: 180,
    },
  ];

  const indexColumns: LiteTableColumn<VectorIndexRow>[] = [
    { key: 'name', render: (row) => row.name, title: t('admin.db.index') },
    { key: 'table', render: (row) => row.table, title: t('admin.db.table'), width: '30%' },
    {
      key: 'method',
      render: (row) => row.method.toUpperCase(),
      title: t('admin.db.indexMethod'),
      width: 100,
    },
    {
      key: 'status',
      listSlot: 'extra',
      render: (row) => (
        <Tag color={row.ready ? 'success' : 'warning'}>
          {t(
            row.ready
              ? 'admin.db.indexReady'
              : row.missing
                ? 'admin.db.indexMissing'
                : 'admin.db.indexNotReady',
          )}
        </Tag>
      ),
      title: t('admin.status'),
    },
  ];

  const graphCounts = (row: GraphRow) => {
    const edges = tableByName.get(row.edges)?.estimatedRows;
    const nodes = tableByName.get(row.nodes)?.estimatedRows;
    return nodes === undefined || edges === undefined
      ? unavailable
      : t('admin.db.graphCounts', { edges: number.format(edges), nodes: number.format(nodes) });
  };
  const refreshCoverage = () =>
    run('coverage', async () => {
      const value = await adminActions.checkVectorCoverage();
      setCoverage({ checkedAt: new Date(), value });
    });

  const query = search.trim().toLowerCase();
  const matchingTables = tables.filter((row) => row.name.includes(query));
  const visibleIndexes = indexes
    .filter(({ ready }) => !attentionOnly || !ready)
    .sort((a, b) => Number(a.ready) - Number(b.ready));
  const clearSearch = () => setSearch('');

  const content = (
    <AsyncBoundary
      data={snapshot}
      error={sync.error}
      isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
      onRetry={sync.revalidate}
    >
      {snapshot && (
        <Flexbox gap={16}>
          {!!sync.error && (
            <AsyncError
              align="start"
              error={sync.error}
              retrying={sync.isValidating}
              title={t('admin.refreshFailed')}
              variant="inline"
              onRetry={sync.revalidate}
            />
          )}
          {tab === 'postgres' && (
            <>
              <div {...stylex.props(databaseChartStyles.grid)}>
                <Flexbox as="section" gap={8} {...stylex.props(databaseChartStyles.panel)}>
                  <h2 {...stylex.props(databaseChartStyles.title)}>{t('admin.databaseSize')}</h2>
                  <Text fontSize={24} weight={600}>
                    {snapshot.sizeBytes === null ? unavailable : formatSize(snapshot.sizeBytes)}
                  </Text>
                  <Text type="secondary">
                    {t('admin.db.trackedTables', { count: number.format(tables.length) })}
                  </Text>
                  <Text type="secondary">
                    {t('admin.db.postgresVersion', {
                      version: snapshot.postgresVersion?.split(' ')[0] ?? unavailable,
                    })}
                  </Text>
                </Flexbox>
                <DatabaseStorageChart tables={tables} />
              </div>
              <div {...stylex.props(catalogueLayout.toolbar)}>
                <SearchBar
                  allowClear
                  aria-label={t('admin.db.searchTables')}
                  enableShortKey={false}
                  placeholder={t('admin.db.searchTables')}
                  value={search}
                  {...stylex.props(catalogueLayout.search)}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <DocumentList
                {...listLayout}
                columns={tableColumns}
                compactAt={800}
                documents={matchingTables.map((row) => ({ ...row, id: row.name }))}
                label={t('admin.db.tables')}
                empty={
                  <Empty
                    description={t(query ? 'admin.db.noMatchingTables' : 'admin.db.noTables')}
                    action={
                      query && <Button onClick={clearSearch}>{t('admin.clearSearch')}</Button>
                    }
                  />
                }
                mobileMetadata={(row) =>
                  t('admin.db.tableMetrics', {
                    rows: number.format(row.estimatedRows),
                    size: formatSize(row.sizeBytes),
                  })
                }
              />
            </>
          )}
          {tab === 'public-laws' && (
            <Flexbox as="section" gap={12}>
              <div {...stylex.props(databaseChartStyles.grid)}>
                <Flexbox gap={12} {...stylex.props(databaseChartStyles.panel)}>
                  <div {...stylex.props(catalogueLayout.toolbar)}>
                    <h2 {...stylex.props(databaseChartStyles.title)}>
                      {t('admin.db.coverageInventory')}
                    </h2>
                    {coverageAvailable && (
                      <Button
                        loading={operations.coverage?.state === 'pending'}
                        size="small"
                        onClick={refreshCoverage}
                      >
                        {t('admin.db.checkCoverage')}
                      </Button>
                    )}
                  </div>
                  {operationError('coverage')}
                  {coverage ? (
                    <Flexbox horizontal align="center" aria-live="polite" gap={14} wrap="wrap">
                      {!!coverage.value.eligibleDocumentCount && (
                        <PublicLawCoverageChart coverage={coverage.value} />
                      )}
                      <Flexbox gap={4}>
                        <Text>
                          {coverage.value.eligibleDocumentCount
                            ? t('admin.db.coverage', {
                                completed: number.format(coverage.value.documentCount),
                                eligible: number.format(coverage.value.eligibleDocumentCount),
                                vectors: number.format(coverage.value.vectorCount),
                              })
                            : t('admin.db.noEligibleDocuments')}
                        </Text>
                        {!!coverage.value.eligibleDocumentCount && (
                          <Text type="secondary">
                            {t('admin.db.coverageRemaining', {
                              count: number.format(
                                coverage.value.eligibleDocumentCount - coverage.value.documentCount,
                              ),
                            })}
                          </Text>
                        )}
                        <Text fontSize={12} type="secondary">
                          {formatCheckedAt(coverage.checkedAt)}
                        </Text>
                      </Flexbox>
                    </Flexbox>
                  ) : (
                    <Text type="secondary">
                      {t(coverageAvailable ? 'admin.notChecked' : 'admin.db.coverageUnavailable')}
                    </Text>
                  )}
                </Flexbox>
                <Flexbox as="section" gap={12} {...stylex.props(databaseChartStyles.panel)}>
                  <h2 {...stylex.props(databaseChartStyles.title)}>{t('admin.db.ingestTitle')}</h2>
                  <Text type="secondary">{t('admin.db.ingestDescription')}</Text>
                  {snapshot.publicLawIngestConfig ? (
                    <PublicLawIngestControl
                      available={!!coverageAvailable}
                      config={snapshot.publicLawIngestConfig}
                    />
                  ) : (
                    <Text type="secondary">{unavailable}</Text>
                  )}
                </Flexbox>
              </div>
              {coverage && <PublicLawEmbeddingModels coverage={coverage.value} mobile={mobile} />}
            </Flexbox>
          )}
          {tab === 'vector' && (
            <>
              <Flexbox as="section" gap={8}>
                <div {...stylex.props(catalogueLayout.toolbar)}>
                  <Text as="h2" fontSize={16} style={{ margin: 0 }} weight={600}>
                    {t('admin.db.vectorIndexes')}
                  </Text>
                  {!!indexes.length && (
                    <Button aria-pressed={attentionOnly} size="small" onClick={changeIndexFilter}>
                      {attentionOnly
                        ? t('admin.db.showAllIndexes')
                        : t('admin.db.showAttentionIndexes', {
                            count: number.format(attentionCount),
                          })}
                    </Button>
                  )}
                </div>
                <DocumentList
                  {...listLayout}
                  columns={indexColumns}
                  documents={visibleIndexes.map((row) => ({ ...row, id: row.name }))}
                  label={t('admin.db.vectorIndexes')}
                  mobileMetadata={(row) => `${row.table} · ${row.method.toUpperCase()}`}
                  empty={
                    <Empty
                      description={t(
                        indexes.length ? 'admin.db.noAttentionIndexes' : 'admin.db.noVectorIndexes',
                      )}
                    />
                  }
                />
              </Flexbox>
              <details>
                <summary>{t('admin.db.vectorStorage')}</summary>
                <Flexbox gap={8} paddingBlock={8}>
                  <Text type="secondary">
                    {snapshot.vectorVersion
                      ? t('admin.db.vectorVersion', { version: snapshot.vectorVersion })
                      : t('admin.db.vectorNotInstalled')}
                  </Text>
                  <DocumentList
                    {...listLayout}
                    empty={<Empty description={t('admin.db.noVectorTables')} />}
                    label={t('admin.db.vectorStorage')}
                    mobileMetadata={(row) => row.vectorTypes.join(', ')}
                    columns={[
                      { key: 'name', render: (row) => row.name, title: t('admin.db.table') },
                      {
                        key: 'type',
                        render: (row) => row.vectorTypes.join(', '),
                        title: t('admin.db.vectorType'),
                      },
                    ]}
                    documents={tables
                      .filter((row) => row.vectorTypes.length > 0)
                      .map((row) => ({ ...row, id: row.name }))}
                  />
                </Flexbox>
              </details>
            </>
          )}
          {tab === 'graph' && (
            <div {...stylex.props(databaseChartStyles.grid)}>
              {snapshot.graphs.map((graph) => {
                const result = graphChecks[graph.kind];
                const checked = result?.value.checkedEdges ?? 0;
                const broken = result?.value.brokenEdges ?? 0;
                const label = t(`admin.db.graph.${graph.kind}`);
                return (
                  <Flexbox
                    as="section"
                    gap={10}
                    key={graph.kind}
                    {...stylex.props(databaseChartStyles.panel)}
                  >
                    <h2 {...stylex.props(databaseChartStyles.title)}>{label}</h2>
                    <Text type="secondary">
                      {t('admin.db.graphOverview', { counts: graphCounts(graph) })}
                    </Text>
                    <Flexbox align="flex-start" aria-live="polite" gap={6}>
                      {!result ? (
                        <Text type="secondary">{t('admin.notChecked')}</Text>
                      ) : (
                        <>
                          {checked ? (
                            <Tag color={broken ? 'warning' : 'success'}>
                              {t('admin.db.graphResult', {
                                broken: number.format(broken),
                                checked: number.format(checked),
                              })}
                            </Tag>
                          ) : (
                            <Tag>{t('admin.db.noGraphLinks')}</Tag>
                          )}
                          {!!checked && (
                            <Progress
                              aria-label={t('admin.db.graphIntegrity')}
                              percent={((checked - broken) / checked) * 100}
                              showInfo={false}
                              size={6}
                              strokeColor={broken ? cssVar.colorWarning : cssVar.colorSuccess}
                            />
                          )}
                          <Text fontSize={12} type="secondary">
                            {formatCheckedAt(result.checkedAt)}
                          </Text>
                        </>
                      )}
                    </Flexbox>
                    {tableByName.has(graph.edges) && tableByName.has(graph.nodes) ? (
                      <Flexbox align="flex-start">
                        <Button
                          aria-label={t('admin.db.checkGraph', { graph: label })}
                          loading={operations[graph.kind]?.state === 'pending'}
                          size="small"
                          onClick={() =>
                            run(graph.kind, async () => {
                              const value = await adminActions.checkGraph(graph.kind);
                              setGraphChecks((previous) => ({
                                ...previous,
                                [graph.kind]: { checkedAt: new Date(), value },
                              }));
                            })
                          }
                        >
                          {t('admin.db.checkLinks')}
                        </Button>
                      </Flexbox>
                    ) : (
                      <Text type="secondary">{t('admin.db.graphTablesUnavailable')}</Text>
                    )}
                    {operationError(graph.kind)}
                  </Flexbox>
                );
              })}
            </div>
          )}
        </Flexbox>
      )}
    </AsyncBoundary>
  );

  return (
    <Flexbox gap={16}>
      <div {...stylex.props(catalogueLayout.toolbar)}>
        <Text aria-live="polite" fontSize={13} type="secondary">
          {snapshot
            ? t('admin.db.dataAsOf', { time: date.format(new Date(snapshot.checkedAt)) })
            : t('admin.db.dataNotLoaded')}
        </Text>
        <Button
          icon={RefreshCwIcon}
          loading={sync.isValidating}
          size="small"
          onClick={sync.revalidate}
        >
          {t('admin.db.refresh')}
        </Button>
      </div>
      {!!snapshot?.failedSections?.length && (
        <Text role="status" type="warning">
          {t('admin.db.partialFailure', {
            sections: snapshot.failedSections
              .map((section) => t(`admin.db.tab.${section === 'tables' ? 'postgres' : section}`))
              .join(', '),
          })}
        </Text>
      )}
      <Tabs
        activeKey={tab}
        size="small"
        styles={{ panel: { paddingBlockStart: 16 } }}
        items={(['postgres', 'vector', 'graph', 'public-laws'] as const).map((key) => ({
          children: key === tab ? content : undefined,
          key,
          label: t(`admin.db.tab.${key}`),
        }))}
        onChange={(key) =>
          setParams((previous) => {
            const next = new URLSearchParams(previous);
            if (key === 'postgres') next.delete('view');
            else next.set('view', key);
            return next;
          })
        }
      />
    </Flexbox>
  );
};
