import { Progress } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import { densityTokens } from '@/styles/density.stylex';

import { catalogueLayout, EMBEDDING_DONUT_SIZE } from './catalogueLayout';
import { EmbeddingSummarySkeleton } from './CatalogueSkeleton';

const styles = stylex.create({
  panel: {
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: cssVar.borderRadiusLG,
    borderStyle: 'solid',
    borderWidth: 1,
    minWidth: 0,
    padding: densityTokens['--lobe-density-card-padding'],
  },
  heading: { fontSize: 16, fontWeight: 600, margin: 0 },
  body: {
    display: 'grid',
    gap: densityTokens['--lobe-density-content-gap'],
    marginBlockStart: densityTokens['--lobe-density-content-gap'],
  },
  donut: { justifySelf: 'center' },
  coverage: {
    display: 'grid',
    gap: 4,
    justifyItems: 'center',
    lineHeight: 1.2,
    maxWidth: 136,
    textAlign: 'center',
    whiteSpace: 'normal',
  },
  total: { fontSize: 32, fontVariantNumeric: 'tabular-nums', fontWeight: 600 },
  secondary: { color: cssVar.colorTextSecondary, fontSize: 12 },
  modelPanel: {
    display: 'grid',
    gap: densityTokens['--lobe-density-content-gap'],
    minWidth: 0,
  },
  modelHeading: { fontSize: 13, fontWeight: 600, margin: 0 },
  models: {
    columnGap: 8,
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto auto',
    listStyle: 'none',
    margin: 0,
    padding: 0,
    rowGap: 10,
  },
  model: {
    alignItems: 'center',
    display: 'grid',
    gridColumnEnd: '-1',
    gridColumnStart: '1',
    gridTemplateColumns: 'subgrid',
    rowGap: 4,
  },
  modelName: { fontSize: 13, gridColumnEnd: '-1', gridColumnStart: '1', overflowWrap: 'anywhere' },
  value: { fontSize: 12, fontVariantNumeric: 'tabular-nums', textAlign: 'end' },
  share: { fontWeight: 600 },
});

export const DocumentEmbeddingStatus = () => {
  const { i18n, t } = useTranslation('file');
  const headingId = useId();
  const modelsHeadingId = useId();
  const sync = legalDocumentActions.useFetchEmbeddingSummary();
  const summary = useLegalDocumentStore(legalDocumentSelectors.embeddingSummary);
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const percent = new Intl.NumberFormat(i18n.resolvedLanguage, {
    maximumFractionDigits: 1,
    style: 'percent',
  });
  const total = summary ? summary.eligibleDocumentCount + summary.metadataOnlyDocumentCount : 0;
  const ratio = (count: number) => (total ? count / total : 0);
  const coverage = ratio(summary?.documentCount ?? 0);

  return (
    <section
      aria-labelledby={headingId}
      {...stylex.props(styles.panel, catalogueLayout.embeddingPanel)}
    >
      <h2 id={headingId} {...stylex.props(styles.heading)}>
        {t('sharedLegal.embeddingTitle')}
      </h2>
      <div {...stylex.props(styles.body)}>
        <AsyncBoundary
          data={summary}
          error={sync.error}
          isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
          loading={<EmbeddingSummarySkeleton />}
          onRetry={sync.revalidate}
        >
          {summary && (
            <>
              {!!sync.error && (
                <AsyncError error={sync.error} variant={'inline'} onRetry={sync.revalidate} />
              )}
              <div {...stylex.props(catalogueLayout.embeddingBody)}>
                <div {...stylex.props(styles.donut)}>
                  <Progress
                    aria-label={t('sharedLegal.embeddingCoverage')}
                    aria-valuetext={`${percent.format(coverage)} (${number.format(summary.documentCount)} / ${number.format(total)})`}
                    percent={coverage * 100}
                    size={EMBEDDING_DONUT_SIZE}
                    strokeColor={coverage ? cssVar.colorSuccess : 'transparent'}
                    strokeWidth={12}
                    type={'circle'}
                    format={() => (
                      <span {...stylex.props(styles.coverage)}>
                        <strong {...stylex.props(styles.total)}>{percent.format(coverage)}</strong>
                        <span {...stylex.props(styles.secondary)}>
                          {t('sharedLegal.embeddingCompleted')}
                        </span>
                        <span {...stylex.props(styles.secondary, styles.value)}>
                          {number.format(summary.documentCount)} / {number.format(total)}
                        </span>
                      </span>
                    )}
                  />
                </div>
                <div {...stylex.props(styles.modelPanel)}>
                  <h3 id={modelsHeadingId} {...stylex.props(styles.modelHeading)}>
                    {t('sharedLegal.embeddingModels')}
                  </h3>
                  {summary.models.length ? (
                    <ul aria-labelledby={modelsHeadingId} {...stylex.props(styles.models)}>
                      {summary.models.map(({ documentCount, model }) => (
                        <li key={model} {...stylex.props(styles.model)}>
                          <code {...stylex.props(styles.modelName)}>
                            {model.split('/').at(-1) || model}
                          </code>
                          <Progress
                            aria-hidden
                            percent={ratio(documentCount) * 100}
                            showInfo={false}
                            size={6}
                            strokeColor={cssVar.colorSuccess}
                          />
                          <span {...stylex.props(styles.secondary, styles.value)}>
                            {number.format(documentCount)}
                          </span>
                          <strong {...stylex.props(styles.value, styles.share)}>
                            {percent.format(ratio(documentCount))}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span {...stylex.props(styles.secondary)}>
                      {t('sharedLegal.embeddingNoModels')}
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
        </AsyncBoundary>
      </div>
    </section>
  );
};
