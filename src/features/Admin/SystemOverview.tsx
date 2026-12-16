import { Alert, Button, Flexbox, Icon, Tag, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronRightIcon, RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useOutletContext } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import { catalogueLayout } from '@/features/SharedLegal/catalogueLayout';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { adminActions } from '@/store/admin/action';
import { adminAuditPageResource, adminOperationPageResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';
import { densityTokens } from '@/styles/density.stylex';

import { AdminAccessError } from './AccessError';
import { adminSections } from './sections';
import { UsageSummary } from './UsageSummary';

const styles = stylex.create({
  link: {
    alignItems: 'center',
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillQuaternary },
    borderBlockEndColor: cssVar.colorBorderSecondary,
    borderBlockEndStyle: 'solid',
    borderBlockEndWidth: 1,
    color: cssVar.colorText,
    display: 'grid',
    gap: densityTokens['--lobe-density-content-gap'],
    gridTemplateColumns: 'auto minmax(0, 1fr) auto',
    minHeight: 44,
    paddingBlock: 8,
    textDecoration: 'none',
  },
  indexLink: { color: cssVar.colorText, textDecoration: 'underline' },
  quickLinkIcon: {
    alignSelf: 'stretch',
    aspectRatio: '1 / 1',
    backgroundColor: cssVar.colorFillTertiary,
    borderRadius: cssVar.borderRadiusSM,
    display: 'grid',
    justifySelf: 'start',
    placeItems: 'center',
  },
});

interface ServiceRow {
  checkedAt?: string;
  id: string;
  name: string;
  status: string;
  tone?: 'success' | 'warning';
}

export const SystemOverview = () => {
  const { i18n, t } = useTranslation('common');
  const viewerId = useOutletContext<string>();
  const mobile = useIsMobileWeb();
  const [usageOpen, setUsageOpen] = useState(false);
  const api = adminActions.useFetchApiCheck(viewerId);
  const sync = adminActions.useFetchStatus(viewerId);
  const healthSync = adminActions.useFetchHealth(viewerId);
  const health = useAdminStore((s) => s.health[viewerId]);
  const activity = { offset: 0, viewerId };
  const auditSync = adminActions.useFetchAuditPage(activity);
  const operationsSync = adminActions.useFetchOperationPage(activity);
  const recent = useAdminStore(
    (s) => s.auditPageEntries[adminAuditPageResource.key(activity)]?.items[0],
  );
  const operations = useAdminStore(
    (s) => s.operationPageEntries[adminOperationPageResource.key(activity)]?.items,
  );
  const apiCheckedAt = useAdminStore((state) => state.apiCheckedAt[viewerId]);
  const snapshot = useAdminStore((state) => state.statuses[viewerId]);
  const { status } = normalizeAsyncError(sync.error);

  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const busy = api.isValidating || sync.isValidating || healthSync.isValidating;
  const check = () =>
    Promise.all([
      api.revalidate(),
      sync.revalidate(),
      healthSync.revalidate(),
      auditSync.revalidate(),
      operationsSync.revalidate(),
    ]);
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const checkedAt = (value: string) => t('admin.checkedAt', { time: date.format(new Date(value)) });
  const needsAttention = snapshot?.vectorIndexesNeedingAttention;
  const dependencyCheck = (value: boolean | null | undefined) =>
    value === true
      ? t('admin.connected')
      : value === false
        ? t('admin.unverified')
        : value === null
          ? t('admin.serviceNotConfigured')
          : t('admin.notChecked');
  const services: ServiceRow[] = [
    {
      checkedAt: apiCheckedAt,
      id: 'api',
      name: t('admin.apiStatus'),
      status: t(
        api.error ? 'admin.unverified' : apiCheckedAt ? 'admin.responding' : 'admin.notChecked',
      ),
      tone: api.error ? 'warning' : apiCheckedAt ? 'success' : undefined,
    },
    {
      checkedAt: snapshot?.checkedAt,
      id: 'postgres',
      name: t('admin.databaseStatus'),
      status: t(
        sync.error || snapshot?.databaseReachable === false
          ? 'admin.unverified'
          : snapshot?.databaseReachable
            ? 'admin.connected'
            : 'admin.notChecked',
      ),
      tone:
        sync.error || snapshot?.databaseReachable === false
          ? 'warning'
          : snapshot?.databaseReachable
            ? 'success'
            : undefined,
    },
    {
      checkedAt: health?.checkedAt,
      id: 'redis',
      name: 'Redis',
      status: dependencyCheck(health?.redis),
      tone: health?.redis === false ? 'warning' : undefined,
    },
    {
      checkedAt: health?.checkedAt,
      id: 'storage',
      name: t('admin.storageStatus'),
      status: dependencyCheck(health?.storage),
      tone: health?.storage === false ? 'warning' : undefined,
    },
    {
      checkedAt: health?.checkedAt,
      id: 'worker',
      name: t('admin.workerStatus'),
      status:
        health?.overdueOperations == null
          ? t('admin.notChecked')
          : t('admin.overdueOperations', { count: health.overdueOperations }),
      tone: health?.overdueOperations ? 'warning' : undefined,
    },
  ];
  const columns: LiteTableColumn<ServiceRow>[] = [
    {
      key: 'service',
      render: (row) => <Text weight={500}>{row.name}</Text>,
      title: t('admin.service'),
    },
    {
      key: 'status',
      listSlot: 'extra',
      render: (row) => <Tag color={row.tone}>{row.status}</Tag>,
      title: t('admin.status'),
    },
    {
      key: 'checkedAt',
      render: (row) => (row.checkedAt ? date.format(new Date(row.checkedAt)) : '—'),
      title: t('admin.lastCheck'),
      width: '36%',
    },
  ];

  return (
    <Flexbox gap={24}>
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
      {!!healthSync.error && (
        <AsyncError error={healthSync.error} variant="inline" onRetry={healthSync.revalidate} />
      )}
      {!!health?.overdueOperations && (
        <Alert
          action={<Link to="/operations">{t('admin.operations')}</Link>}
          title={t('admin.overdueOperations', { count: health.overdueOperations })}
          type="warning"
        />
      )}
      {!!operations?.some(({ state }) => state === 'failed') && (
        <Alert
          action={<Link to="/operations?state=failed">{t('admin.operations')}</Link>}
          title={t('admin.failedOperations')}
          type="warning"
        />
      )}
      {typeof needsAttention === 'number' && needsAttention > 0 && (
        <Alert
          showIcon
          title={t('admin.vectorAttention', { count: number.format(needsAttention) })}
          type="warning"
          variant="outlined"
          action={
            <Link to="/database?view=vector&indexes=attention" {...stylex.props(styles.indexLink)}>
              {t('admin.viewAttentionIndexes')}
            </Link>
          }
        />
      )}
      {!sync.error && snapshot?.vectorIndexesNeedingAttention === null && (
        <Alert showIcon title={t('admin.indexCheckUnavailable')} type="warning" variant="plain" />
      )}
      <Flexbox as="section" gap={8}>
        <div {...stylex.props(catalogueLayout.toolbar)}>
          <Text as="h2" fontSize={16} style={{ margin: 0 }} weight={600}>
            {t('admin.services')}
          </Text>
          <Button icon={RefreshCwIcon} loading={busy} size="small" onClick={check}>
            {t('admin.checkAgain')}
          </Button>
        </div>
        <div aria-live="polite">
          <DocumentList
            columns={columns}
            compactAt={720}
            documents={services}
            empty={null}
            label={t('admin.services')}
            mobile={mobile}
            mobileMetadata={(row) => (row.checkedAt ? checkedAt(row.checkedAt) : null)}
          />
        </div>
      </Flexbox>
      <Flexbox align="start" as="section" gap={8}>
        <Button aria-expanded={usageOpen} onClick={() => setUsageOpen(!usageOpen)}>
          {t('admin.chatUsage')}
        </Button>
        {usageOpen && <UsageSummary viewerId={viewerId} />}
      </Flexbox>
      <Flexbox as="section" gap={4}>
        <Text as="h2" fontSize={16} style={{ margin: 0 }} weight={600}>
          {t('admin.quickLinks')}
        </Text>
        {[
          {
            ...adminSections.users,
            summary:
              snapshot?.accountCount == null
                ? snapshot
                  ? t('admin.statusUnavailable')
                  : t('admin.notChecked')
                : t('admin.accountsSummary', { count: number.format(snapshot.accountCount) }),
          },
          {
            ...adminSections.provider,
            summary:
              health?.providersWithModels == null
                ? t('admin.providerSummary')
                : t('admin.providersWithModels', { count: health.providersWithModels }),
          },
          { ...adminSections.serviceModel, summary: t('admin.serviceModelSummary') },
          { ...adminSections.database, summary: t('admin.databaseSummary') },
          {
            ...adminSections.operations,
            summary: operations?.[0]
              ? t(`admin.operationState.${operations[0].state}`)
              : t('admin.noOperations'),
          },
          {
            ...adminSections.auditLog,
            summary: recent
              ? `${date.format(new Date(recent.createdAt))} · ${recent.action}`
              : t('admin.noAuditEvents'),
          },
        ].map(({ icon, segment, summary, titleKey }) => (
          <Link key={segment} to={`/${segment}`} {...stylex.props(styles.link)}>
            <span aria-hidden="true" {...stylex.props(styles.quickLinkIcon)}>
              <Icon icon={icon} size={20} />
            </span>
            <Flexbox gap={2}>
              <Text weight={500}>{t(titleKey)}</Text>
              <Text fontSize={13} type="secondary">
                {summary}
              </Text>
            </Flexbox>
            <Icon icon={ChevronRightIcon} size={16} />
          </Link>
        ))}
      </Flexbox>
    </Flexbox>
  );
};
