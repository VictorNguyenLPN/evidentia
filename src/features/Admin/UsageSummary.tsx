import { Flexbox, Select, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { adminActions } from '@/store/admin/action';
import { adminUsageResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';

export const UsageSummary = ({ viewerId }: { viewerId: string }) => {
  const { t, i18n } = useTranslation('common');
  const [days, setDays] = useState<7 | 30>(7);
  const params = { days, viewerId };
  const sync = adminActions.useFetchUsage(params);
  const usage = useAdminStore((s) => s.usage[adminUsageResource.key(params)]);
  const format = new Intl.NumberFormat(i18n.resolvedLanguage);
  const money = new Intl.NumberFormat(i18n.resolvedLanguage, {
    currency: 'USD',
    maximumFractionDigits: 6,
    style: 'currency',
  });
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <Flexbox gap={8}>
      <Select
        label={t('admin.usageWindow')}
        value={days}
        options={([7, 30] as const).map((value) => ({
          label: t('admin.usageDays', { count: value }),
          value,
        }))}
        onSelect={(value) => setDays(value === 30 ? 30 : 7)}
      />
      <AsyncBoundary
        data={usage}
        error={sync.error}
        isLoading={!usage && !sync.error}
        onRetry={sync.revalidate}
      >
        {!!sync.error && (
          <AsyncError error={sync.error} variant="inline" onRetry={sync.revalidate} />
        )}
        {usage && (
          <>
            <Text fontSize={12} type="secondary">
              {date.format(new Date(usage.from))} – {date.format(new Date(usage.until))}
            </Text>
            {usage.groups.length === 0 && <Text>{t('admin.noRecordedUsage')}</Text>}
            {usage.groups.map((row) => (
              <Flexbox horizontal align="center" gap={12} key={row.scope} wrap="wrap">
                <Text strong>{t(`admin.usageScope.${row.scope}`)}</Text>
                <Text>
                  {t('admin.usageRecordedTokens', { count: format.format(row.tokenCount) })}
                </Text>
                <Text>
                  {t('admin.usageRecordedCost', {
                    cost: row.cost === null ? '—' : money.format(row.cost),
                  })}
                </Text>
              </Flexbox>
            ))}
          </>
        )}
      </AsyncBoundary>
    </Flexbox>
  );
};
