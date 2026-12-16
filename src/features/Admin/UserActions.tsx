import {
  Button,
  createModal,
  Flexbox,
  Input,
  ModalFooter,
  Text,
  toast,
  useModalContext,
} from '@lobehub/ui';
import { EllipsisIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { normalizeAsyncError } from '@/libs/swr/normalizeError';
import type { AdminUser, AdminUserAction } from '@/services/admin';
import { adminActions } from '@/store/admin/action';
import { adminUserDetailsResource } from '@/store/admin/projection';
import { useAdminStore } from '@/store/admin/store';

import { UserIdentity, UserRoleBadge } from './UserAccount';

type AccountAction = AdminUserAction | 'delete';

const AccountDetails = ({ user, viewerId }: { user: AdminUser; viewerId: string }) => {
  const { i18n, t } = useTranslation('common');
  const { close } = useModalContext();
  const reasonId = useId();
  const [action, setAction] = useState<AccountAction>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState(false);
  const params = { userId: user.id, viewerId };
  const sync = adminActions.useFetchUserDetails(params);
  const details = useAdminStore((s) => s.userDetailsEntries[adminUserDetailsResource.key(params)]);
  const deletionBlocked = details && (details.ownedWorkspaces > 0 || details.transferPending);

  const submit = async () => {
    if (!action || !reason.trim() || busy || (action === 'delete' && (!details || deletionBlocked)))
      return;
    setBusy(true);
    try {
      if (action === 'delete') {
        await adminActions.deleteUser(user.id, reason);
        setQueued(true);
      } else {
        await adminActions.updateUser(user.id, action, reason);
        toast.success(t('admin.accountUpdated'));
        close();
      }
    } catch (error) {
      const { status } = normalizeAsyncError(error);
      toast.error(
        t(status === 409 || status === 412 ? 'admin.accountActionBlocked' : 'operationFailed'),
      );
      void sync.revalidate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('admin.accountDetails')}>
          <UserIdentity user={user} />
          <Text>{user.id}</Text>
          <Flexbox horizontal gap={8} wrap="wrap">
            <UserRoleBadge role={user.role} />
            <Text>{t(user.blocked ? 'admin.accountBlocked' : 'admin.accountActive')}</Text>
            <Text>{t(user.emailVerified ? 'admin.emailVerified' : 'admin.emailUnverified')}</Text>
          </Flexbox>
          <Text type="secondary">
            {t('admin.accountCreated', {
              date: new Intl.DateTimeFormat(i18n.resolvedLanguage).format(new Date(user.createdAt)),
            })}
          </Text>
          <Flexbox horizontal gap={8} wrap="wrap">
            <Text type="secondary">
              {t('admin.columns.files')} · {user.fileCount}
            </Text>
            <Text type="secondary">
              {t('admin.columns.messages')} · {user.messageCount}
            </Text>
            <Text type="secondary">
              {t('admin.chatTokens')} · {user.tokenCount}
            </Text>
          </Flexbox>
        </ModalSection>
        <AsyncBoundary
          data={details}
          error={sync.error}
          isLoading={!details && !sync.error}
          onRetry={sync.revalidate}
        >
          {details && (
            <ModalSection heading={t('admin.accountAccess')}>
              <Text>{t('admin.sessionCount', { count: details.sessions })}</Text>
              {details.memberships.map(({ id, name, role }) => (
                <Text key={id}>
                  {name} · {role}
                </Text>
              ))}
              {details.ownedWorkspaces > 0 && (
                <Text type="warning">
                  {t('admin.transferWorkspaceFirst', { count: details.ownedWorkspaces })}
                </Text>
              )}
              {details.transferPending && <Text type="warning">{t('deleteHistoryMigrating')}</Text>}
            </ModalSection>
          )}
        </AsyncBoundary>
        {queued ? (
          <Flexbox gap={4} role="status">
            <Text>{t('admin.userDeletionQueued')}</Text>
            <Link to="/operations?kind=deleteUser" onClick={close}>
              {t('admin.operations')}
            </Link>
          </Flexbox>
        ) : (
          user.id !== viewerId && (
            <ModalSection heading={t('admin.accountActions')}>
              {action ? (
                <Flexbox gap={8}>
                  <Text strong>{t(`admin.accountAction.${action}`)}</Text>
                  {action === 'delete' && (
                    <Text>
                      {t('admin.deleteUserConfirm', {
                        account: user.email || user.name || user.id,
                      })}
                    </Text>
                  )}
                  <label htmlFor={reasonId}>{t('admin.changeReason')}</label>
                  <Input
                    id={reasonId}
                    maxLength={300}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </Flexbox>
              ) : (
                <Flexbox horizontal gap={8} wrap="wrap">
                  {(
                    [
                      user.role === 'admin' ? 'user' : 'admin',
                      user.blocked ? 'unban' : 'ban',
                      'revoke',
                      'delete',
                    ] satisfies AccountAction[]
                  ).map((item) => (
                    <Button
                      danger={item === 'delete'}
                      disabled={item === 'delete' && (!details || !!deletionBlocked)}
                      key={item}
                      size="small"
                      onClick={() => setAction(item)}
                    >
                      {t(`admin.accountAction.${item}`)}
                    </Button>
                  ))}
                </Flexbox>
              )}
            </ModalSection>
          )
        )}
      </ModalBody>
      <ModalFooter>
        <Button
          disabled={busy}
          onClick={() => (action && !queued ? setAction(undefined) : close())}
        >
          {t(action && !queued ? 'cancel' : 'close')}
        </Button>
        {action && !queued && (
          <Button
            danger={action === 'delete'}
            disabled={!reason.trim() || (action === 'delete' && (!details || !!deletionBlocked))}
            loading={busy}
            variant="primary"
            onClick={submit}
          >
            {t(action === 'delete' ? 'admin.deletePermanently' : 'confirm')}
          </Button>
        )}
      </ModalFooter>
    </>
  );
};

export const UserActions = ({ user, viewerId }: { user: AdminUser; viewerId: string }) => {
  const { t } = useTranslation('common');
  return (
    <Button
      aria-label={`${t('admin.accountDetails')} · ${user.email || user.name || user.id}`}
      icon={EllipsisIcon}
      size="small"
      title={t('admin.accountDetails')}
      variant="ghost"
      onClick={() =>
        createModal({
          content: <AccountDetails user={user} viewerId={viewerId} />,
          footer: null,
          title: t('admin.accountDetails'),
          width: 'min(92vw, 560px)',
        })
      }
    />
  );
};
