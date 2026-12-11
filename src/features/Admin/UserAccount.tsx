import { Flexbox, Tag, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';

import { UserAvatar } from '@/components/UserAvatar';
import type { AdminRole, AdminUser } from '@/services/admin';

const styles = stylex.create({
  avatar: { flex: 'none' },
  identity: { minWidth: 0, overflowWrap: 'anywhere' },
  planLabel: { color: `color-mix(in srgb, currentColor 60%, ${cssVar.colorText})` },
});

const samplePlans = ['free', 'plus', 'pro'] as const;
const planColors = {
  free: undefined,
  plus: 'blue',
  pro: 'purple',
  unlimited: 'gold',
} as const;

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

export const UserPlanBadge = ({ user }: { user: AdminUser }) => {
  const { t } = useTranslation('common');
  // Keep each sample stable when searching or paging through accounts.
  const sample = Array.from(user.id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const plan = user.role === 'admin' ? 'unlimited' : samplePlans[sample % samplePlans.length];
  const color = planColors[plan];
  return (
    <Tag
      classNames={color ? { text: stylex.props(styles.planLabel).className } : undefined}
      color={color}
    >
      {t(`admin.plan.${plan}`)}
    </Tag>
  );
};
