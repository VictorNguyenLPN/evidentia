import { Button, confirmModal, Empty, Flexbox, SearchBar, Tag, Text, toast } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import type { LiteTableColumn } from '@/components/LiteTable';
import { UserAvatar } from '@/components/UserAvatar';
import { ADMIN_PAGE_SIZE, ADMIN_SEARCH_MAX_LENGTH } from '@/const/admin';
import { catalogueLayout } from '@/features/SharedLegal/catalogueLayout';
import { DocumentList } from '@/features/SharedLegal/DocumentList';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import type { AdminRole, AdminUser } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import { selectAdminUserPage, useAdminStore } from '@/store/admin/store';

import { AdminAccessError } from './AccessError';
import { adminSections } from './sections';

const styles = stylex.create({
  account: { minWidth: 0, overflowWrap: 'anywhere', paddingInlineEnd: 8 },
  email: { color: cssVar.colorTextSecondary, minWidth: 0, overflowWrap: 'anywhere' },
});

const AVATAR_SIZE = 28;
const AVATAR_GAP = 10;

const AccountResults = ({
  onClear,
  search,
  viewerId,
}: {
  onClear: () => void;
  search: string;
  viewerId: string;
}) => {
  const { t } = useTranslation('common');
  const mobile = useIsMobileWeb();
  const [offset, setOffset] = useState(0);
  const [savingId, setSavingId] = useState<string>();
  const params = { offset, search, viewerId };
  const sync = adminActions.useFetchUsers(params);
  const page = useAdminStore(selectAdminUserPage(params));
  const { status } = normalizeAsyncError(sync.error);
  const loading = !page && (sync.isValidating || !sync.error);

  if (status === 401 || status === 403) return <AdminAccessError status={status} />;

  const changeRole = (user: AdminUser, role: AdminRole) => {
    const account = user.email || user.name || user.id;
    confirmModal({
      content: t('admin.confirmRole', { email: account, role: t(`admin.role.${role}`) }),
      okText: t('save'),
      onOk: async () => {
        setSavingId(user.id);
        try {
          await adminActions.updateRole(user.id, role);
        } catch (error) {
          toast.error(t('operationFailed'));
          const { status } = normalizeAsyncError(error);
          if (status === 401 || status === 403) await sync.revalidate();
          throw error;
        } finally {
          setSavingId(undefined);
        }
      },
      title: t('admin.changeRole'),
    });
  };

  const columns: LiteTableColumn<AdminUser>[] = [
    {
      key: 'account',
      listSlot: 'title',
      render: (user) => (
        <Flexbox horizontal align="center" gap={AVATAR_GAP} {...stylex.props(styles.account)}>
          <UserAvatar
            aria-hidden
            name={user.name || user.email || user.id}
            size={AVATAR_SIZE}
            style={{ flex: 'none' }}
          />
          <Text weight={500}>{user.name || '—'}</Text>
        </Flexbox>
      ),
      title: t('admin.accounts'),
    },
    {
      key: 'identity',
      render: (user) => <span {...stylex.props(styles.email)}>{user.email || '—'}</span>,
      title: t('admin.columns.email'),
      width: '35%',
    },
    {
      key: 'role',
      listLabel: t('admin.columns.role'),
      listSlot: 'extra',
      render: (user) => (
        <Tag color={user.role === 'admin' ? 'info' : undefined} size="small">
          {t(`admin.role.${user.role}`)}
        </Tag>
      ),
      title: t('admin.columns.role'),
      width: 136,
    },
    {
      key: 'actions',
      listSlot: 'actions',
      render: (user) => {
        if (user.id === viewerId) return null;
        const nextRole = user.role === 'admin' ? 'user' : 'admin';
        const action = t(`admin.makeRole.${nextRole}`);
        return (
          <Button
            aria-label={`${action} · ${user.email || user.name || user.id}`}
            disabled={!!savingId || sync.isValidating}
            loading={savingId === user.id}
            size="small"
            type="text"
            onClick={() => changeRole(user, nextRole)}
          >
            {action}
          </Button>
        );
      },
      title: t('admin.columns.actions'),
      width: 188,
    },
  ];

  const listProps = {
    columns,
    compactAt: 720,
    empty: (
      <Empty
        action={search && <Button onClick={onClear}>{t('admin.clearSearch')}</Button>}
        description={t(search ? 'admin.noMatches' : 'admin.empty')}
        icon={UsersIcon}
      />
    ),
    label: t(adminSections.users.titleKey),
    mobile,
    mobileMetadata: (user: AdminUser) => user.email,
  };

  return (
    <AsyncBoundary
      data={page}
      error={sync.error}
      isLoading={loading}
      loading={<DocumentList loading {...listProps} />}
      onRetry={sync.revalidate}
    >
      {!!sync.error && <AsyncError error={sync.error} variant="inline" onRetry={sync.revalidate} />}
      <DocumentList {...listProps} documents={page?.users} />
      {page && (offset > 0 || page.total > ADMIN_PAGE_SIZE) && (
        <Flexbox horizontal gap={8} justify="flex-end" wrap="wrap">
          <Button
            disabled={!offset || !!savingId}
            size="small"
            onClick={() => setOffset(offset - ADMIN_PAGE_SIZE)}
          >
            {t('admin.previousPage')}
          </Button>
          <Button
            disabled={offset + ADMIN_PAGE_SIZE >= page.total || !!savingId}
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
  const updateQuery = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };

  return (
    <Flexbox gap={16}>
      <div {...stylex.props(catalogueLayout.toolbar)}>
        <SearchBar
          allowClear
          aria-label={t('admin.searchUsers')}
          enableShortKey={false}
          maxLength={ADMIN_SEARCH_MAX_LENGTH}
          placeholder={t('admin.searchUsers')}
          style={{ flex: '1 1 240px', maxWidth: 520, minWidth: 0 }}
          value={input}
          onChange={(event) => updateQuery(event.target.value)}
        />
      </div>
      <AccountResults
        key={search}
        search={search}
        viewerId={viewerId}
        onClear={() => updateQuery('')}
      />
    </Flexbox>
  );
};
