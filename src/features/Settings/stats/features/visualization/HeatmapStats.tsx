import { formatDuration as formatDurationMs } from '@lobechat/utils';
import { Block, Flexbox, Skeleton } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { statsActions, statsSelectors, useStatsStore } from '@/store/stats';

import { HeatmapType } from '../../types';

const styles = stylex.create({
  grid: {
    display: 'grid',
    gap: 8,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 112px), 1fr))',
    margin: 0,
  },
  label: { color: cssVar.colorTextSecondary, fontSize: 12, overflowWrap: 'anywhere' },
  metric: {
    backgroundColor: cssVar.colorFillQuaternary,
    borderRadius: cssVar.borderRadius,
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    minWidth: 0,
    paddingBlock: '10px',
    paddingInline: '12px',
  },
  profileGrid: {
    gridTemplateColumns: {
      'default': 'repeat(5, minmax(0, 1fr))',
      '@media (max-width: 600px)': 'repeat(6, minmax(0, 1fr))',
    },
  },
  profileMetric: {
    gridColumn: { 'default': 'auto', '@media (max-width: 600px)': 'span 2' },
    paddingInline: { 'default': '12px', '@media (max-width: 600px)': '8px' },
  },
  profileStreak: {
    gridColumn: { 'default': 'auto', '@media (max-width: 600px)': 'span 3' },
  },
  value: {
    color: cssVar.colorText,
    fontSize: 20,
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 600,
    lineHeight: 1.4,
    margin: 0,
    order: -1,
  },
});

/**
 * Render a wall-clock duration in seconds as a compact "1h 15m" / "15m 20s" /
 * "45s" string. Returns '--' when there is nothing to show.
 */
const formatDuration = (seconds?: number) => {
  if (!seconds || seconds < 1) return '--';
  return formatDurationMs(seconds * 1000);
};

/**
 * Token-dimension summary row for the activity heatmap. The peak / streak figures
 * are derived from the daily token-heatmap series (same replica entry as the heatmap,
 * so the request is deduped); the longest-task duration comes from the agent
 * operations' wall-clock time. The profile also shows the total for this period.
 */
const HeatmapStats = memo(({ includeTotal = false }: { includeTotal?: boolean }) => {
  const { t, i18n } = useTranslation('auth');

  const activity = statsActions.useFetchHeatmap(HeatmapType.Tokens);
  const data = useStatsStore(statsSelectors.settledHeatmap(HeatmapType.Tokens));
  const duration = statsActions.useFetchMaxTaskDuration();
  const maxTaskDuration = useStatsStore(statsSelectors.maxTaskDuration);

  const stats = useMemo(() => {
    if (!data?.length) return { current: 0, longest: 0, peak: 0, total: 0 };

    let total = 0;
    let peak = 0;
    let longest = 0;
    let run = 0;
    for (const item of data) {
      total += item.count;
      if (item.count > peak) peak = item.count;
      if (item.count > 0) {
        run += 1;
        if (run > longest) longest = run;
      } else {
        run = 0;
      }
    }

    // Current streak: trailing consecutive active days. The last bucket (today)
    // may legitimately be 0 because the day isn't over, so it doesn't break it.
    let current = 0;
    for (let i = data.length - 1; i >= 0; i -= 1) {
      if (data[i].count > 0) current += 1;
      else if (i === data.length - 1) continue;
      else break;
    }

    return { current, longest, peak, total };
  }, [data]);

  const formatTokens = new Intl.NumberFormat(i18n.language, { notation: 'compact' }).format;
  const days = new Intl.NumberFormat(i18n.language, { style: 'unit', unit: 'day' }).format;
  const activityError = data === undefined ? activity.error : undefined;
  const durationError = maxTaskDuration === undefined ? duration.error : undefined;
  const values = data === undefined ? undefined : stats;

  const items = [
    ...(includeTotal
      ? [
          {
            error: activityError,
            label: t('stats.heatmapStats.totalTokens'),
            value: values && formatTokens(values.total),
          },
        ]
      : []),
    {
      error: activityError,
      label: t('stats.heatmapStats.peakTokens'),
      value: values && formatTokens(values.peak),
    },
    {
      error: durationError,
      label: t('stats.heatmapStats.longestTask'),
      value: maxTaskDuration === undefined ? undefined : formatDuration(maxTaskDuration),
    },
    {
      error: activityError,
      label: t('stats.heatmapStats.longestStreak'),
      value: values && days(values.longest),
    },
    {
      error: activityError,
      label: t('stats.heatmapStats.currentStreak'),
      value: values && days(values.current),
    },
  ];

  const content = (
    <>
      <dl {...stylex.props(styles.grid, includeTotal && styles.profileGrid)}>
        {items.map(({ error, label, value }, index) => (
          <div
            key={label}
            {...stylex.props(
              styles.metric,
              includeTotal && styles.profileMetric,
              includeTotal && index > 2 && styles.profileStreak,
            )}
          >
            <dt {...stylex.props(styles.label)}>{label}</dt>
            <dd {...stylex.props(styles.value)}>
              {value ?? (error ? '—' : <Skeleton height={28} width={48} />)}
            </dd>
          </div>
        ))}
      </dl>
      {Boolean(activityError || durationError) && (
        <AsyncError
          error={activityError ?? durationError}
          variant="inline"
          retrying={Boolean(
            (activityError && activity.isValidating) || (durationError && duration.isValidating),
          )}
          onRetry={() => {
            if (activityError) void activity.revalidate();
            if (durationError) void duration.revalidate();
          }}
        />
      )}
    </>
  );

  return includeTotal ? (
    <Flexbox gap={8}>{content}</Flexbox>
  ) : (
    <Block gap={8} padding={8} variant="outlined">
      {content}
    </Block>
  );
});

export { HeatmapStats };
