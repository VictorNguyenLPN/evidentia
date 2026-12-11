import { formatSize } from '@lobechat/utils';
import { Button, Flexbox, Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { RefreshCwIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { StatisticCard } from '@/components/StatisticCard';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { adminActions } from '@/store/admin/action';
import { useAdminStore } from '@/store/admin/store';
import { useDensityTokens } from '@/styles/density';

import { AdminAccessError } from './AccessError';

const styles = stylex.create({
  metrics: {
    display: 'grid',
    gap: 12,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
  },
});

const SystemStatus = ({ section }: { section: 'database' | 'overview' }) => {
  const { i18n, t } = useTranslation('common');
  const { cardPadding } = useDensityTokens();
  const viewerId = useOutletContext<string>();
  const sync = adminActions.useFetchStatus(viewerId);
  const snapshot = useAdminStore((state) => state.statuses[viewerId]);
  const { status } = normalizeAsyncError(sync.error);
  const isDatabase = section === 'database';

  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  return (
    <Flexbox gap={16}>
      {(isDatabase || (snapshot && !sync.error)) && (
        <Flexbox
          horizontal
          align="center"
          gap={8}
          justify={isDatabase ? 'space-between' : 'flex-end'}
          wrap="wrap"
        >
          {isDatabase && <Text type="secondary">{t('admin.databaseDescription')}</Text>}
          {snapshot && !sync.error && (
            <Button
              icon={RefreshCwIcon}
              loading={sync.isValidating}
              size="small"
              onClick={sync.revalidate}
            >
              {t('admin.refresh')}
            </Button>
          )}
        </Flexbox>
      )}
      <AsyncBoundary
        data={snapshot}
        error={sync.error}
        isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
        onRetry={sync.revalidate}
      >
        {snapshot && (
          <>
            {!!sync.error && (
              <AsyncError error={sync.error} variant="inline" onRetry={sync.revalidate} />
            )}
            <div {...stylex.props(styles.metrics)}>
              {!isDatabase && (
                <StatisticCard
                  padding={cardPadding}
                  statistic={{ value: t('admin.responding') }}
                  title={t('admin.apiStatus')}
                  variant="outlined"
                />
              )}
              <StatisticCard
                padding={cardPadding}
                statistic={{ value: t('admin.connected') }}
                title={t('admin.databaseStatus')}
                variant="outlined"
              />
              {isDatabase ? (
                <StatisticCard
                  padding={cardPadding}
                  title={t('admin.databaseSize')}
                  variant="outlined"
                  statistic={{
                    value:
                      snapshot.sizeBytes === null
                        ? t('admin.statusUnavailable')
                        : formatSize(snapshot.sizeBytes),
                  }}
                />
              ) : (
                <StatisticCard
                  padding={cardPadding}
                  title={t('admin.accountCount')}
                  variant="outlined"
                  statistic={{
                    value: new Intl.NumberFormat(i18n.resolvedLanguage).format(
                      snapshot.accountCount,
                    ),
                  }}
                />
              )}
            </div>
            <Text type="secondary">
              {t('admin.checkedAt', {
                time: new Date(snapshot.checkedAt).toLocaleString(i18n.resolvedLanguage, {
                  dateStyle: 'medium',
                  timeStyle: 'medium',
                }),
              })}
            </Text>
          </>
        )}
      </AsyncBoundary>
    </Flexbox>
  );
};

export const SystemOverview = () => <SystemStatus section="overview" />;

export const DatabaseManagement = () => <SystemStatus section="database" />;
