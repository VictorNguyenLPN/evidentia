import { Button, Empty, Flexbox, SearchBar, Select, Tag } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { DocumentList } from '@/components/DocumentList';
import type { LiteTableColumn } from '@/components/LiteTable';
import { ADMIN_PAGE_SIZE, ADMIN_SEARCH_MAX_LENGTH } from '@/const/admin';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import type { AdminUser, AdminUserFilters } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import { selectAdminUserPage, useAdminStore } from '@/store/admin/store';

import { AdminAccessError } from './AccessError';
import { UserIdentity, UserRoleBadge } from './UserAccount';
import { UserActions } from './UserActions';

const ALL_FILTER_VALUES = 'all';

const styles = stylex.create({
  filterTrigger: { paddingInline: 8 },
  filters: {
    display: 'grid',
    flexGrow: '1',
    flexShrink: '1',
    flexBasis: '394px',
    gap: 8,
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 126px), 1fr))',
    minWidth: 0,
  },
  search: { flexGrow: '1', flexShrink: '1', flexBasis: '240px', minWidth: 0 },
  toolbar: {
    alignItems: 'flex-end',
    display: 'flex',
    flexWrap: 'wrap',
    gap: 12,
    maxWidth: 720,
  },
});

const AccountResults = ({
  filters,
  search,
  viewerId,
}: {
  filters: AdminUserFilters;
  search: string;
  viewerId: string;
}) => {
  const { i18n, t } = useTranslation('common');
  const mobile = useIsMobileWeb();
  const [offset, setOffset] = useState(0);
  const params = { offset, search, viewerId, ...filters };
  const sync = adminActions.useFetchUsers(params);
  const page = useAdminStore(selectAdminUserPage(params));
  const { status } = normalizeAsyncError(sync.error);
  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
  const columns: LiteTableColumn<AdminUser>[] = [
    {
      key: 'account',
      listSlot: 'title',
      render: (user) => <UserIdentity user={user} />,
      title: t('admin.accounts'),
    },
    {
      key: 'role',
      listSlot: 'extra',
      render: (user) => <UserRoleBadge role={user.role} />,
      title: t('admin.columns.role'),
    },
    {
      key: 'status',
      listSlot: 'extra',
      render: (user) => (
        <Tag color={user.blocked ? 'warning' : undefined}>
          {t(user.blocked ? 'admin.accountBlocked' : 'admin.accountActive')}
        </Tag>
      ),
      title: t('admin.status'),
    },
    {
      key: 'emailVerified',
      render: (user) => t(user.emailVerified ? 'admin.emailVerified' : 'admin.emailUnverified'),
      title: t('admin.emailVerification'),
    },
    {
      key: 'tokenCount',
      listSlot: 'extra',
      listLabel: t('admin.chatTokens'),
      render: (user) => number.format(user.tokenCount),
      title: t('admin.chatTokens'),
    },
    {
      key: 'details',
      listSlot: 'actions',
      render: (user) => <UserActions user={user} viewerId={viewerId} />,
      title: t('admin.columns.actions'),
      width: 92,
    },
  ];
  const listProps = {
    columns,
    compactAt: 760,
    mobile,
    empty: <Empty description={t('admin.noMatches')} icon={UsersIcon} />,
    label: t('admin.userManagement'),
    mobileMetadata: (user: AdminUser) =>
      t(user.emailVerified ? 'admin.emailVerified' : 'admin.emailUnverified'),
  };

  return (
    <AsyncBoundary
      data={page}
      error={sync.error}
      isLoading={!page && !sync.error}
      loading={<DocumentList {...listProps} loading />}
      onRetry={sync.revalidate}
    >
      {!!sync.error && <AsyncError error={sync.error} variant="inline" onRetry={sync.revalidate} />}
      <DocumentList {...listProps} documents={page?.users} />
      {page && (offset > 0 || page.total > ADMIN_PAGE_SIZE) && (
        <Flexbox horizontal gap={8} justify="flex-end" wrap="wrap">
          <Button
            disabled={!offset}
            size="small"
            onClick={() => setOffset(offset - ADMIN_PAGE_SIZE)}
          >
            {t('admin.previousPage')}
          </Button>
          <Button
            disabled={offset + ADMIN_PAGE_SIZE >= page.total}
            size="small"
            onClick={() => setOffset(offset + ADMIN_PAGE_SIZE)}
          >
            {t('admin.nextPage')}
          </Button>
        </Flexbox>
      )}
    </AsyncBoundary>
  );
};

export const UserManagement = () => {
  const { t } = useTranslation('common');
  const viewerId = useOutletContext<string>();
  const [params, setParams] = useSearchParams();
  const input = params.get('q')?.slice(0, ADMIN_SEARCH_MAX_LENGTH) ?? '';
  const search = useDebounce(input.trim(), { wait: 250 });
  const role = params.get('role');
  const state = params.get('state');
  const verified = params.get('verified');
  const filters: AdminUserFilters = {
    role: role === 'admin' || role === 'user' ? role : undefined,
    state: state === 'active' || state === 'blocked' ? state : undefined,
    verified: verified === 'yes' ? true : verified === 'no' ? false : undefined,
  };
  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <Flexbox gap={16}>
      <div {...stylex.props(styles.toolbar)}>
        <SearchBar
          {...stylex.props(styles.search)}
          label={t('admin.searchAccountLabel')}
          maxLength={ADMIN_SEARCH_MAX_LENGTH}
          placeholder={t('admin.searchAccounts')}
          value={input}
          onChange={(event) => update('q', event.target.value)}
        />
        <div {...stylex.props(styles.filters)}>
          {[
            {
              key: 'role',
              label: t('admin.columns.role'),
              options: [
                [t('admin.role.admin'), 'admin'],
                [t('admin.role.user'), 'user'],
              ],
              value: filters.role ?? '',
            },
            {
              key: 'state',
              label: t('admin.status'),
              options: [
                [t('admin.accountActive'), 'active'],
                [t('admin.accountBlocked'), 'blocked'],
              ],
              value: filters.state ?? '',
            },
            {
              key: 'verified',
              label: t('admin.emailVerification'),
              options: [
                [t('admin.emailVerified'), 'yes'],
                [t('admin.emailUnverified'), 'no'],
              ],
              value: filters.verified === undefined ? '' : verified,
            },
          ].map(({ key, label, options, value }) => (
            <Select
              classNames={{ trigger: stylex.props(styles.filterTrigger).className }}
              key={key}
              label={label}
              popupMatchSelectWidth={false}
              suffixIconProps={{ size: 12 }}
              value={value || ALL_FILTER_VALUES}
              options={[
                {
                  label,
                  options: [
                    { label: t('visibilityFilter.all'), value: ALL_FILTER_VALUES },
                    ...options.map(([label, value]) => ({ label, value })),
                  ],
                },
              ]}
              onSelect={(value) => update(key, value === ALL_FILTER_VALUES ? '' : value)}
            />
          ))}
        </div>
      </div>
      <AccountResults
        filters={filters}
        key={JSON.stringify([search, filters])}
        search={search}
        viewerId={viewerId}
      />
    </Flexbox>
  );
};
