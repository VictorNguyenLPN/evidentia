import { Button, confirmModal, Empty, Flexbox, Modal, SearchBar, Text, toast } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useDebounce } from 'ahooks';
import { UsersIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import type { LiteTableColumn } from '@/components/LiteTable';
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
import { UserIdentity, UserPlanBadge, UserRoleBadge } from './UserAccount';
import { USER_ACTION_ICON_INSET, UserActions } from './UserActions';

const styles = stylex.create({
  deleteNotice: { overflowWrap: 'anywhere' },
});

const usageColumns = [
  { key: 'fileCount', label: 'admin.columns.files', width: 104 },
  { key: 'messageCount', label: 'admin.columns.messages', width: 84 },
  { key: 'tokenCount', label: 'admin.columns.tokens', width: 110 },
] as const;

const AccountResults = ({
  onClear,
  search,
  viewerId,
}: {
  onClear: () => void;
  search: string;
  viewerId: string;
}) => {
  const { i18n, t } = useTranslation('common');
  const mobile = useIsMobileWeb();
  const [offset, setOffset] = useState(0);
  const [savingId, setSavingId] = useState<string>();
  const [deleteTarget, setDeleteTarget] = useState<AdminUser>();
  const [deleting, setDeleting] = useState(false);
  const params = { offset, search, viewerId };
  const sync = adminActions.useFetchUsers(params);
  const page = useAdminStore(selectAdminUserPage(params));
  const number = new Intl.NumberFormat(i18n.resolvedLanguage);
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

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await adminActions.deleteUser(deleteTarget.id);
      setDeleteTarget(undefined);
      if (offset > 0 && page?.users.length === 1) setOffset(offset - ADMIN_PAGE_SIZE);
      toast.success(t('admin.userDeleted'));
    } catch (error) {
      const { status } = normalizeAsyncError(error);
      toast.error(t(status === 409 ? 'deleteHistoryMigrating' : 'operationFailed'));
      if (status === 401 || status === 403) await sync.revalidate();
    } finally {
      setDeleting(false);
    }
  };

  const columns: LiteTableColumn<AdminUser>[] = [
    {
      key: 'account',
      listSlot: 'title',
      render: (user) => <UserIdentity user={user} />,
      title: t('admin.accounts'),
    },
    {
      key: 'role',
      listLabel: t('admin.columns.role'),
      listSlot: 'extra',
      render: (user) => <UserRoleBadge role={user.role} />,
      title: t('admin.columns.role'),
      width: 88,
    },
    {
      key: 'plan',
      listLabel: t('admin.columns.plan'),
      listSlot: 'extra',
      render: (user) => <UserPlanBadge user={user} />,
      title: t('admin.columns.plan'),
      width: 112,
    },
    ...usageColumns.map(({ key, label, width }): LiteTableColumn<AdminUser> => ({
      key,
      listLabel: t(label),
      listSlot: 'extra',
      render: (user) => number.format(user[key]),
      title: t(label),
      width,
    })),
    {
      key: 'actions',
      listSlot: 'actions',
      render: (user) => (
        <UserActions
          canChangeRole={user.id !== viewerId}
          changingRole={savingId === user.id}
          disabled={!!savingId || deleting || sync.isValidating}
          user={user}
          onChangeRole={changeRole}
          onDelete={user.id !== viewerId ? () => setDeleteTarget(user) : undefined}
        />
      ),
      title: (
        <span style={{ paddingInlineStart: USER_ACTION_ICON_INSET }}>
          {t('admin.columns.actions')}
        </span>
      ),
      width: 144,
    },
  ];

  const listProps = {
    columns,
    compactAt: 800,
    empty: (
      <Empty
        action={search && <Button onClick={onClear}>{t('admin.clearSearch')}</Button>}
        description={t(search ? 'admin.noMatches' : 'admin.empty')}
        icon={UsersIcon}
      />
    ),
    label: t(adminSections.users.titleKey),
    mobile,
    mobileMetadata: () => null,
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
            disabled={!offset || !!savingId || deleting}
            size="small"
            onClick={() => setOffset(offset - ADMIN_PAGE_SIZE)}
          >
            {t('admin.previousPage')}
          </Button>
          <Button
            disabled={offset + ADMIN_PAGE_SIZE >= page.total || !!savingId || deleting}
            size="small"
            onClick={() => setOffset(offset + ADMIN_PAGE_SIZE)}
          >
            {t('admin.nextPage')}
          </Button>
        </Flexbox>
      )}
      <Modal
        cancelButtonProps={{ disabled: deleting }}
        cancelText={t('cancel')}
        closable={!deleting}
        confirmLoading={deleting}
        draggable={false}
        keyboard={!deleting}
        maskClosable={!deleting}
        okButtonProps={{ danger: true }}
        okText={t('admin.deletePermanently')}
        open={!!deleteTarget}
        styles={{ wrapper: { height: '100dvh', width: '100dvw' } }}
        title={t('admin.deleteUser')}
        width="min(92vw, 400px)"
        onCancel={() => !deleting && setDeleteTarget(undefined)}
        onOk={confirmDelete}
      >
        <Text {...stylex.props(styles.deleteNotice)}>
          {t('admin.deleteUserConfirm', {
            account: deleteTarget?.email || deleteTarget?.name || deleteTarget?.id,
          })}
        </Text>
      </Modal>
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
