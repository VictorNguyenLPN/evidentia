import {
  Button,
  CopyButton,
  copyToClipboard,
  createModal,
  Flexbox,
  ModalFooter,
  Text,
  toast,
  useModalContext,
} from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { CopyIcon, EllipsisIcon, ShieldMinusIcon, ShieldPlusIcon, Trash2Icon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ModalBody, ModalSection } from '@/components/ModalLayout';
import type { AdminRole, AdminUser } from '@/services/admin';

import { UserIdentity, UserPlanBadge, UserRoleBadge } from './UserAccount';

const styles = stylex.create({
  accountId: { minWidth: 0, overflowWrap: 'anywhere' },
  details: {
    alignItems: 'center',
    columnGap: 16,
    display: 'grid',
    gridTemplateColumns: 'auto minmax(0, 1fr)',
    margin: 0,
    rowGap: 12,
  },
  value: { margin: 0 },
});

const ACTION_ICON_SIZE = 16;
const SMALL_ICON_BUTTON_WIDTH = 24;
export const USER_ACTION_ICON_INSET = (SMALL_ICON_BUTTON_WIDTH - ACTION_ICON_SIZE) / 2;

const UserDetails = ({ user }: { user: AdminUser }) => {
  const { t } = useTranslation('common');
  const { close } = useModalContext();

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('admin.accountDetails')}>
          <UserIdentity user={user} />
          <dl {...stylex.props(styles.details)}>
            <Text as="dt" type="secondary">
              {t('admin.accountId')}
            </Text>
            <dd {...stylex.props(styles.value)}>
              <Flexbox horizontal align="center" gap={4}>
                <Text {...stylex.props(styles.accountId)}>{user.id}</Text>
                <CopyButton
                  aria-label={t('admin.copyAccountId')}
                  content={user.id}
                  size="small"
                  title={t('admin.copyAccountId')}
                />
              </Flexbox>
            </dd>
            <Text as="dt" type="secondary">
              {t('admin.columns.role')}
            </Text>
            <dd {...stylex.props(styles.value)}>
              <UserRoleBadge role={user.role} />
            </dd>
            <Text as="dt" type="secondary">
              {t('admin.columns.plan')}
            </Text>
            <dd {...stylex.props(styles.value)}>
              <UserPlanBadge user={user} />
            </dd>
          </dl>
        </ModalSection>
      </ModalBody>
      <ModalFooter>
        <Button onClick={close}>{t('close')}</Button>
      </ModalFooter>
    </>
  );
};

export const UserActions = ({
  canChangeRole,
  changingRole,
  disabled,
  onChangeRole,
  onDelete,
  user,
}: {
  canChangeRole: boolean;
  changingRole: boolean;
  disabled: boolean;
  onChangeRole: (user: AdminUser, role: AdminRole) => void;
  onDelete?: () => void;
  user: AdminUser;
}) => {
  const { t } = useTranslation('common');
  const account = user.email || user.name || user.id;
  const nextRole = user.role === 'admin' ? 'user' : 'admin';
  const RoleIcon = nextRole === 'admin' ? ShieldPlusIcon : ShieldMinusIcon;
  const roleAction = t(`admin.makeRole.${nextRole}`);
  const detailAction = t('admin.accountDetails');

  return (
    <Flexbox horizontal align="center" gap={4}>
      <Button
        aria-label={`${t('admin.copyEmail')} · ${account}`}
        disabled={!user.email}
        icon={<CopyIcon size={ACTION_ICON_SIZE} />}
        size="small"
        title={t('admin.copyEmail')}
        variant="ghost"
        onClick={async () => {
          if (!user.email) return;
          try {
            await copyToClipboard(user.email);
            toast.success(t('copySuccess'));
          } catch {
            toast.error(t('copyFail'));
          }
        }}
      />
      {canChangeRole && (
        <Button
          aria-label={`${roleAction} · ${account}`}
          disabled={disabled}
          icon={<RoleIcon size={ACTION_ICON_SIZE} />}
          loading={changingRole}
          size="small"
          title={roleAction}
          variant="ghost"
          onClick={() => onChangeRole(user, nextRole)}
        />
      )}
      <Button
        aria-label={`${detailAction} · ${account}`}
        icon={<EllipsisIcon size={ACTION_ICON_SIZE} />}
        size="small"
        title={detailAction}
        variant="ghost"
        onClick={() =>
          createModal({
            content: <UserDetails user={user} />,
            footer: null,
            styles: {
              popup: { height: '100dvh', width: '100dvw' },
            },
            title: detailAction,
            width: 'min(92vw, 560px)',
          })
        }
      />
      {onDelete && (
        <Button
          danger
          aria-label={`${t('admin.deleteUser')} · ${account}`}
          disabled={disabled}
          icon={<Trash2Icon size={ACTION_ICON_SIZE} />}
          size="small"
          title={t('admin.deleteUser')}
          variant="ghost"
          onClick={onDelete}
        />
      )}
    </Flexbox>
  );
};
