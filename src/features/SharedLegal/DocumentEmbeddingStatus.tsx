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
  coverage: { display: 'grid', gap: 2 },
  total: { fontSize: 26, fontVariantNumeric: 'tabular-nums', fontWeight: 600, lineHeight: 1.15 },
  secondary: { color: cssVar.colorTextSecondary, fontSize: 12 },
  counts: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: densityTokens['--lobe-density-content-gap'],
  },
  count: { fontVariantNumeric: 'tabular-nums', fontWeight: 600 },
  recommended: { display: 'grid', gap: 2, minWidth: 0 },
  models: { display: 'grid', gap: 8, listStyle: 'none', margin: 0, padding: 0 },
  model: {
    borderColor: cssVar.colorBorderSecondary,
    borderTopStyle: 'solid',
    borderTopWidth: 1,
    display: 'grid',
    gap: 4,
    overflowWrap: 'anywhere',
    paddingBlockStart: 8,
  },
  modelName: { fontSize: 13, overflowWrap: 'anywhere' },
});

export const DocumentEmbeddingStatus = () => {
  const { i18n, t } = useTranslation('file');
  const headingId = useId();
  const sync = legalDocumentActions.useFetchEmbeddingSummary();
  const summary = useLegalDocumentStore(legalDocumentSelectors.embeddingSummary);
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);

  return (
    <section aria-labelledby={headingId} {...stylex.props(styles.panel)}>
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
              <div {...stylex.props(styles.coverage)}>
                <span {...stylex.props(styles.total)}>
                  {number.format(summary.documentCount)} /{' '}
                  {number.format(summary.eligibleDocumentCount)}
                </span>
                <span {...stylex.props(styles.secondary)}>
                  {t('sharedLegal.embeddingCoverage')}
                </span>
                <div aria-hidden>
                  <Progress
                    showInfo={false}
                    size={'small'}
                    percent={
                      summary.eligibleDocumentCount
                        ? (summary.documentCount / summary.eligibleDocumentCount) * 100
                        : 0
                    }
                  />
                </div>
              </div>
              {/* <div {...stylex.props(styles.counts)}>
                <span {...stylex.props(styles.secondary)}>
                  {t('sharedLegal.embeddingVectors')}{' '}
                  <strong {...stylex.props(styles.count)}>
                    {number.format(summary.vectorCount)}
                  </strong>
                </span>
                <span {...stylex.props(styles.secondary)}>
                  {t('sharedLegal.embeddingMetadataOnly')}{' '}
                  <strong {...stylex.props(styles.count)}>
                    {number.format(summary.metadataOnlyDocumentCount)}
                  </strong>
                </span>
              </div> */}
              <div {...stylex.props(styles.recommended)}>
                <span {...stylex.props(styles.secondary)}>
                  {t('sharedLegal.embeddingRecommended')}
                </span>
                <div>
                  <code {...stylex.props(styles.modelName)}>{summary.recommendedModel.model}</code>
                  <span {...stylex.props(styles.secondary)}>
                    {' '}
                    · {summary.recommendedModel.provider}
                  </span>
                </div>
              </div>
              {summary.models.length > 0 && (
                <ul aria-label={t('sharedLegal.embeddingModels')} {...stylex.props(styles.models)}>
                  {summary.models.map(
                    ({ dimensions, documentCount, model, provider, vectorCount }) => (
                      <li
                        key={JSON.stringify([provider, model, dimensions])}
                        {...stylex.props(styles.model)}
                      >
                        <div>
                          <code {...stylex.props(styles.modelName)}>{model}</code>
                          <span {...stylex.props(styles.secondary)}>
                            {' '}
                            · {provider} ·{' '}
                            {t('sharedLegal.embeddingDimensions', { count: dimensions })}
                          </span>
                        </div>
                        <div {...stylex.props(styles.counts)}>
                          <span {...stylex.props(styles.secondary)}>
                            {t('sharedLegal.embeddingCoverage')}{' '}
                            <strong {...stylex.props(styles.count)}>
                              {number.format(documentCount)}
                            </strong>
                          </span>
                          <span {...stylex.props(styles.secondary)}>
                            {t('sharedLegal.embeddingVectors')}{' '}
                            <strong {...stylex.props(styles.count)}>
                              {number.format(vectorCount)}
                            </strong>
                          </span>
                        </div>
                      </li>
                    ),
                  )}
                </ul>
              )}
            </>
          )}
        </AsyncBoundary>
      </div>
    </section>
  );
};
