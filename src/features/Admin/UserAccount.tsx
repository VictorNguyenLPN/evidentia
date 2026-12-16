import { Flexbox, Tag, Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

import { UserAvatar } from '@/components/UserAvatar';
import type { AdminRole, AdminUser } from '@/services/admin';

const styles = stylex.create({
  avatar: { flex: 'none' },
  identity: { minWidth: 0, overflowWrap: 'anywhere' },
});

export const UserIdentity = ({ user }: { user: AdminUser }) => (
  <Flexbox horizontal align="center" gap={10}>
    <UserAvatar
      aria-hidden
      name={user.name || user.email || user.id}
      size={28}
      {...stylex.props(styles.avatar)}
    />
    <Flexbox {...stylex.props(styles.identity)}>
      <Text strong>{user.name || '—'}</Text>
      {user.email && (
        <Text fontSize={12} textTransform="lowercase" type="secondary">
          {user.email}
        </Text>
      )}
    </Flexbox>
  </Flexbox>
);

export const UserRoleBadge = ({ role }: { role: AdminRole }) => {
  const { t } = useTranslation('common');
  return <Tag color={role === 'admin' ? 'info' : undefined}>{t(`admin.role.${role}`)}</Tag>;
};
