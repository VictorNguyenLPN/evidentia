import { Flexbox, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ActivityHeatmap } from '@/features/Settings/stats/features/visualization/ActivityHeatmap';
import { HeatmapType } from '@/features/Settings/stats/types';
import { statsActions, statsSelectors, useStatsStore } from '@/store/stats';
import type { StatsHeatmap } from '@/store/stats/projection';

const styles = stylex.create({
  chart: {
    outlineColor: { 'default': null, ':focus-visible': cssVar.colorPrimary },
    outlineOffset: 4,
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineWidth: { 'default': null, ':focus-visible': 2 },
  },
});

const dayOffsets = new Map([
  ['ArrowDown', 1],
  ['ArrowLeft', -7],
  ['ArrowRight', 7],
  ['ArrowUp', -1],
]);

export const ProfileActivityHeatmap = () => {
  const { t, i18n } = useTranslation('auth');
  const detailId = useId();
  const chartRef = useRef<HTMLDivElement>(null);
  const [selectedDate, setSelectedDate] = useState<string>();
  const { error } = statsActions.useFetchHeatmap(HeatmapType.Tokens);
  const data = useStatsStore(statsSelectors.settledHeatmap(HeatmapType.Tokens));
  const latestDate = data?.at(-1)?.date;

  useLayoutEffect(() => {
    if (!latestDate) return;
    const calendar = chartRef.current?.querySelector('svg');
    const viewport = calendar?.parentElement;
    if (!calendar || !viewport) return;

    // Anchor overflow to the latest week while keeping dates in chronological order.
    viewport.dir = 'rtl';
    calendar.style.direction = 'ltr';
    viewport.scrollLeft = 0;
  }, [latestDate]);

  // The summary above already offers a retry for this same query.
  if (data === undefined && error) return null;

  const selectedIndex = data?.findIndex(({ date }) => date === selectedDate) ?? -1;
  const selectedActivity = data?.at(selectedIndex);
  const formatCount = new Intl.NumberFormat(i18n.language).format;
  const formatDate = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format;

  const detail = ({ count, date }: StatsHeatmap[number]) =>
    t('heatmaps.tooltipTokens', { count: formatCount(count), date: formatDate(new Date(date)) });

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const offset = dayOffsets.get(event.key);
    if (offset === undefined || !data?.length || event.target !== event.currentTarget) return;

    event.preventDefault();
    const index = selectedIndex < 0 ? data.length - 1 : selectedIndex;
    const next = data[Math.min(data.length - 1, Math.max(0, index + offset))];
    setSelectedDate(next.date);
    chartRef.current
      ?.querySelector(`[data-date="${next.date}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return (
    <Flexbox gap={8}>
      <ActivityHeatmap
        tokens
        aria-describedby={selectedActivity ? detailId : undefined}
        aria-label={t('heatmaps.tokenActivity')}
        blockMargin={3}
        blockSize={12}
        customTooltip={detail}
        data={data ?? []}
        data-profile-activity-heatmap=""
        dir="ltr"
        loading={!data}
        ref={chartRef}
        role="region"
        showTooltip={!!latestDate}
        tabIndex={latestDate ? 0 : undefined}
        width="100%"
        onKeyDown={handleKeyDown}
        onValueChange={latestDate ? ({ date }) => setSelectedDate(date) : undefined}
        {...stylex.props(styles.chart)}
      />
      {selectedActivity && (
        <Text fontSize={12} id={detailId} role="status" type="secondary">
          {detail(selectedActivity)}
        </Text>
      )}
    </Flexbox>
  );
};
