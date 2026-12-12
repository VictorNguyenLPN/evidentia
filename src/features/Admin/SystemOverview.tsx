import { Alert, Button, Flexbox, Icon, Tag, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronRightIcon, RefreshCwIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useOutletContext } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import type { LiteTableColumn } from '@/components/LiteTable';
import { catalogueLayout } from '@/features/SharedLegal/catalogueLayout';
import { DocumentList } from '@/features/SharedLegal/DocumentList';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import { adminActions } from '@/store/admin/action';
import { useAdminStore } from '@/store/admin/store';
import { densityTokens } from '@/styles/density.stylex';

import { AdminAccessError } from './AccessError';
import { adminSections } from './sections';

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
  const api = adminActions.useFetchApiCheck(viewerId);
  const sync = adminActions.useFetchStatus(viewerId);
  const apiCheckedAt = useAdminStore((state) => state.apiCheckedAt[viewerId]);
  const snapshot = useAdminStore((state) => state.statuses[viewerId]);
  const { status } = normalizeAsyncError(sync.error);

  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const busy = api.isValidating || sync.isValidating;
  const check = () => Promise.all([api.revalidate(), sync.revalidate()]);
  const date = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const checkedAt = (value: string) => t('admin.checkedAt', { time: date.format(new Date(value)) });
  const needsAttention = snapshot?.vectorIndexesNeedingAttention;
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
      {typeof needsAttention === 'number' && needsAttention > 0 && (
        <Alert
          showIcon
          title={t('admin.vectorAttention', { count: number.format(needsAttention) })}
          type="warning"
          variant="outlined"
          action={
            <Link
              to="/admin/database?view=vector&indexes=attention"
              {...stylex.props(styles.indexLink)}
            >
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
          { ...adminSections.provider, summary: t('admin.providerSummary') },
          { ...adminSections.serviceModel, summary: t('admin.serviceModelSummary') },
          { ...adminSections.database, summary: t('admin.databaseSummary') },
        ].map(({ icon, segment, summary, titleKey }) => (
          <Link key={segment} to={`/admin/${segment}`} {...stylex.props(styles.link)}>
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
