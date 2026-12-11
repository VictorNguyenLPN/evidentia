'use client';

import { Button, createStaticStyles, cssVar, Empty, Flexbox, Skeleton, Text } from '@lobehub/ui';
import { Database, FlaskConical, Plus } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { BenchmarkCard } from '@/features/Eval/BenchmarkCard';
import { createCreateBenchmarkModal } from '@/features/Eval/CreateBenchmarkModal';
import { createExperimentModal, ExperimentSummaryCard } from '@/features/Eval/Experiments';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import {
  benchmarkSelectors,
  datasetSelectors,
  experimentSelectors,
  useEvalStore,
} from '@/store/eval';
import { densityVars } from '@/styles/densityVars';

const styles = createStaticStyles(({ css }) => ({
  container: css`
    overflow-y: auto;
    padding-block: 24px;
    padding-inline: 32px;
  `,
  grid: css`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(480px, 100%), 1fr));
    gap: 20px;
  `,
  datasetRow: css`
    display: flex;
    gap: ${densityVars.contentGap};
    align-items: center;

    padding-block: 14px;
    padding-inline: ${densityVars.cardPadding};
    border: 1px solid ${cssVar.colorBorderSecondary};
    border-radius: ${cssVar.borderRadiusLG};

    color: inherit;
    text-decoration: none;

    transition: border-color 0.15s ease;

    &:hover {
      border-color: ${cssVar.colorBorder};
    }
  `,
  datasetIcon: css`
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;

    width: 32px;
    height: 32px;
    border-radius: 10px;

    background: ${cssVar.colorFillTertiary};
  `,
  skeletonCard: css`
    padding: 20px;
    border: 1px solid ${cssVar.colorBorderSecondary};
    border-radius: ${cssVar.borderRadiusLG};
    background: ${cssVar.colorBgContainer};
  `,
  title: css`
    margin: 0;
    line-height: 1.3;
  `,
}));

// Loading placeholder that reuses the benchmark-card chrome so loading → loaded
// is a content swap, not a relayout (ux §4.1).
const SkeletonGrid = memo(() => (
  <div className={styles.grid}>
    {[0, 1, 2, 3].map((i) => (
      <Flexbox className={styles.skeletonCard} gap={16} key={i}>
        <Flexbox horizontal gap={12}>
          <Skeleton.Avatar shape={'square'} size={36} />
          <Flexbox flex={1} gap={8}>
            <Skeleton height={14} width={160} />
            <Skeleton height={12} width={220} />
          </Flexbox>
        </Flexbox>
        <Skeleton height={64} />
      </Flexbox>
    ))}
  </div>
));

const EvalOverview = memo(() => {
  const { t } = useTranslation('eval');
  const mobile = useIsMobileWeb();
  // The Evaluation Lab shows its own benchmarks, datasets and experiments;
  // Lobe Bench's live in the same tables and have their own pages.
  const benchmarkList = useEvalStore(benchmarkSelectors.agentBenchmarkList);
  const useFetchBenchmarks = useEvalStore((s) => s.useFetchBenchmarks);
  const useFetchAllDatasets = useEvalStore((s) => s.useFetchAllDatasets);
  const { data, isLoading, error, mutate } = useFetchBenchmarks();
  useFetchAllDatasets();
  const allDatasets = useEvalStore(datasetSelectors.agentDatasets);

  const experimentList = useEvalStore(experimentSelectors.agentExperimentList);
  const useFetchExperiments = useEvalStore((s) => s.useFetchExperiments);
  const {
    data: experimentData,
    isLoading: isLoadingExperiments,
    error: experimentError,
    mutate: mutateExperiments,
  } = useFetchExperiments();

  // Purpose-built onboarding empty — only reached when the fetch succeeded with
  // zero benchmarks. A *failed* fetch is gated ahead of this by AsyncBoundary so
  // we never invite the user to re-create benchmarks they already own (ux Read
  // §1.1 error-as-empty trap).
  const emptyState = (
    <Flexbox align={'center'} flex={1} justify={'center'}>
      <Empty description={t('benchmark.empty')} icon={FlaskConical}>
        <Button
          icon={Plus}
          style={{ marginTop: 16 }}
          type={'primary'}
          onClick={() => createCreateBenchmarkModal()}
        >
          {t('overview.createBenchmark')}
        </Button>
      </Empty>
    </Flexbox>
  );

  // Same contract for the experiments grid (ux Read: empty is a real page with
  // a CTA, not a blank grid).
  const experimentsEmptyState = (
    <Flexbox align={'center'} flex={1} justify={'center'}>
      <Empty description={t('experiment.empty')} icon={FlaskConical}>
        {!mobile && (
          <Button
            icon={Plus}
            style={{ marginTop: 16 }}
            type={'primary'}
            onClick={() => createExperimentModal()}
          >
            {t('overview.createExperiment')}
          </Button>
        )}
      </Empty>
    </Flexbox>
  );
  const createBenchmark = benchmarkList.length > 0 && (
    <Button icon={Plus} type={'primary'} onClick={() => createCreateBenchmarkModal()}>
      {t('overview.createBenchmark')}
    </Button>
  );

  return (
    <Flexbox
      className={styles.container}
      gap={32}
      height={'100%'}
      style={mobile ? { paddingBlockStart: 56, paddingInline: 16 } : undefined}
      width={'100%'}
    >
      {!mobile && (
        <Flexbox horizontal align={'center'} gap={16} justify={'space-between'}>
          <Flexbox gap={4} style={{ minWidth: 0 }}>
            <Text ellipsis as={'h1'} className={styles.title} fontSize={30} weight={600}>
              {t('overview.title')}
            </Text>
            <Text type={'secondary'}>{t('overview.subtitle')}</Text>
          </Flexbox>
          {createBenchmark}
        </Flexbox>
      )}

      {/* Experiments */}
      <Flexbox gap={16}>
        <Flexbox horizontal align={'center'} justify={'space-between'}>
          <Text as={'h2'} style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
            {t('overview.sections.experiments.title')}
          </Text>
          <Button icon={Plus} size={'small'} onClick={() => createExperimentModal()}>
            {t('overview.createExperiment')}
          </Button>
        </Flexbox>
        <AsyncBoundary
          data={experimentData}
          empty={experimentsEmptyState}
          error={experimentError}
          errorVariant={'block'}
          isEmpty={experimentList.length === 0}
          isLoading={isLoadingExperiments}
          loading={<SkeletonGrid />}
          onRetry={() => mutateExperiments()}
        >
          <div className={styles.grid}>
            {experimentList.map((experiment) => (
              <ExperimentSummaryCard experiment={experiment} key={experiment.id} />
            ))}
          </div>
        </AsyncBoundary>
      </Flexbox>

      {/* Benchmarks */}
      <Flexbox gap={16}>
        <Flexbox horizontal align={'center'} gap={8} justify={'space-between'}>
          <Text as={'h2'} style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
            {t('overview.sections.benchmarks.title')}
          </Text>
          {mobile && createBenchmark}
        </Flexbox>
        {/* Body: error / loading / empty / grid (error gated before empty) */}
        <AsyncBoundary
          data={data}
          empty={emptyState}
          error={error}
          errorVariant={'block'}
          isEmpty={benchmarkList.length === 0}
          isLoading={isLoading}
          loading={<SkeletonGrid />}
          onRetry={() => mutate()}
        >
          <div className={styles.grid}>
            {benchmarkList.map((benchmark: any) => (
              <BenchmarkCard
                bestScore={benchmark.bestScore}
                datasetCount={benchmark.datasetCount}
                description={benchmark.description}
                id={benchmark.id}
                key={benchmark.id}
                name={benchmark.name}
                recentRuns={benchmark.recentRuns}
                runCount={benchmark.runCount}
                source={benchmark.source}
                tags={benchmark.tags}
                testCaseCount={benchmark.testCaseCount}
              />
            ))}
          </div>
        </AsyncBoundary>
      </Flexbox>

      {/* Every dataset, benchmark-owned or not. A dataset need not belong to a
          benchmark, and every other listing is benchmark-scoped, so this is the
          only place all of them are visible. */}
      <Flexbox gap={16}>
        <Text as={'h2'} style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
          {t('overview.sections.datasets.title')}
        </Text>
        {allDatasets && allDatasets.length > 0 ? (
          <div className={styles.grid}>
            {allDatasets.map(
              (dataset: {
                benchmarkId?: string | null;
                description?: string | null;
                id: string;
                name: string;
              }) => (
                <WorkspaceLink
                  className={styles.datasetRow}
                  key={dataset.id}
                  to={`/eval/datasets/${dataset.id}`}
                >
                  <div className={styles.datasetIcon}>
                    <Database size={16} style={{ color: cssVar.colorTextSecondary }} />
                  </div>
                  <Flexbox gap={2} style={{ minWidth: 0 }}>
                    <Text ellipsis weight={500}>
                      {dataset.name}
                    </Text>
                    <Text ellipsis fontSize={12} type="secondary">
                      {dataset.description || t('overview.sections.datasets.noBenchmark')}
                    </Text>
                  </Flexbox>
                </WorkspaceLink>
              ),
            )}
          </div>
        ) : (
          <Text fontSize={12} type="secondary">
            {t('overview.sections.datasets.empty')}
          </Text>
        )}
      </Flexbox>
    </Flexbox>
  );
});

export default EvalOverview;
