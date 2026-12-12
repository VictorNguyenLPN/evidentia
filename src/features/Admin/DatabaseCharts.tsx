import { formatSize } from '@lobechat/utils';
import { Flexbox, Progress, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

import { densityTokens } from '@/styles/density.stylex';
import type { AdminDatabaseTableStats, AdminLegalEmbeddingCoverage } from '@/types/adminDatabase';

export const databaseChartStyles = stylex.create({
  grid: {
    display: 'grid',
    gap: densityTokens['--lobe-density-section-gap'],
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
  },
  panel: {
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: cssVar.borderRadiusLG,
    borderStyle: 'solid',
    borderWidth: 1,
    minWidth: 0,
    padding: densityTokens['--lobe-density-card-padding'],
  },
  title: { fontSize: 14, fontWeight: 600, margin: 0 },
});

export const DatabaseStorageChart = ({ tables }: { tables: AdminDatabaseTableStats[] }) => {
  const { t } = useTranslation('common');
  const largest = [...tables].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 5);
  const max = largest[0]?.sizeBytes ?? 0;
  if (!max) return null;

  return (
    <Flexbox as="section" gap={10} {...stylex.props(databaseChartStyles.panel)}>
      <h2 {...stylex.props(databaseChartStyles.title)}>{t('admin.db.largestTables')}</h2>
      {largest.map(({ name, sizeBytes }) => (
        <Flexbox gap={4} key={name}>
          <Flexbox horizontal gap={8} justify="space-between" wrap="wrap">
            <Text fontSize={13}>{name}</Text>
            <Text fontSize={13} type="secondary">
              {formatSize(sizeBytes)}
            </Text>
          </Flexbox>
          <Progress
            aria-hidden
            percent={(sizeBytes / max) * 100}
            showInfo={false}
            size={5}
            strokeColor={cssVar.colorPrimary}
          />
        </Flexbox>
      ))}
    </Flexbox>
  );
};

export const PublicLawCoverageChart = ({ coverage }: { coverage: AdminLegalEmbeddingCoverage }) => {
  const { i18n, t } = useTranslation('common');
  const eligible = coverage.eligibleDocumentCount;
  const ratio = eligible ? coverage.documentCount / eligible : 0;
  const percent = new Intl.NumberFormat(i18n.resolvedLanguage, {
    maximumFractionDigits: 1,
    style: 'percent',
  }).format(ratio);

  return (
    <Progress
      aria-label={t('admin.db.coverageTitle')}
      aria-valuetext={percent}
      percent={ratio * 100}
      size={110}
      strokeColor={cssVar.colorPrimary}
      type="circle"
      format={() => (
        <Text fontSize={20} weight={600}>
          {percent}
        </Text>
      )}
    />
  );
};
