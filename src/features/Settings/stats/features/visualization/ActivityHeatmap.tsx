import { Heatmaps, type HeatmapsProps } from '@lobehub/charts';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import { formatIntergerNumber, formatShortenNumber } from '@/utils/format';

type ActivityHeatmapProps = Omit<HeatmapsProps, 'ref'> & {
  ref?: Ref<HTMLDivElement>;
  tokens: boolean;
};

export const ActivityHeatmap = ({ tokens, ...props }: ActivityHeatmapProps) => {
  const { t } = useTranslation('auth');
  const tooltipKey = tokens ? 'heatmaps.tooltipTokens' : 'heatmaps.tooltip';

  return (
    <Heatmaps
      hideTotalCount={tokens}
      maxLevel={4}
      customTooltip={(activity) =>
        t(tooltipKey, {
          count: tokens
            ? formatShortenNumber(activity.count)
            : formatIntergerNumber(activity.count),
          date: activity.date,
        })
      }
      labels={{
        legend: { less: t('heatmaps.legend.less'), more: t('heatmaps.legend.more') },
        months: [
          t('heatmaps.months.jan'),
          t('heatmaps.months.feb'),
          t('heatmaps.months.mar'),
          t('heatmaps.months.apr'),
          t('heatmaps.months.may'),
          t('heatmaps.months.jun'),
          t('heatmaps.months.jul'),
          t('heatmaps.months.aug'),
          t('heatmaps.months.sep'),
          t('heatmaps.months.oct'),
          t('heatmaps.months.nov'),
          t('heatmaps.months.dec'),
        ],
        tooltip: t(tooltipKey),
        totalCount: t(tokens ? 'heatmaps.totalCountTokens' : 'heatmaps.totalCount'),
      }}
      {...props}
    />
  );
};
