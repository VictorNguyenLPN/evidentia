import { Plans } from '@lobechat/types';
import { Button, type DropdownItem, DropdownMenu, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  ChevronRight,
  ChevronsUpDown,
  CircleHelp,
  LogOut,
  Palette,
  Settings2,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';
import { UserAvatar } from '@/features/User/UserAvatar';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useCloseOnNavigate } from '@/hooks/useCloseOnNavigate';
import { useSignOut } from '@/hooks/useSignOut';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

const styles = stylex.create({
  avatarRow: { alignItems: 'center', display: 'flex', flex: '1', gap: 8, minWidth: 0 },
  details: { display: 'flex', flex: '1', flexDirection: 'column', minWidth: 0, textAlign: 'start' },
  footer: {
    borderBlockStartColor: cssVar.colorBorderSecondary,
    borderBlockStartStyle: 'solid',
    borderBlockStartWidth: 1,
    flexShrink: 0,
    padding: 6,
  },
  name: {
    color: cssVar.colorText,
    fontSize: 13,
    fontWeight: 500,
    lineHeight: '18px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  plan: { color: cssVar.colorTextSecondary, fontSize: 12, lineHeight: '16px' },
  popup: { width: 'min(288px, var(--anchor-width), var(--available-width))' },
  trigger: {
    backgroundColor: { 'default': null, ':is([data-popup-open])': cssVar.colorFillTertiary },
    gap: 8,
    minHeight: 48,
    paddingInline: 8,
  },
});

interface AccountMenuProps {
  helpItems: DropdownItem[];
  onHelpOpenChange: (open: boolean) => void;
  showSettings: boolean;
  showUpgrade: boolean;
}

const AccountMenu = ({
  helpItems,
  onHelpOpenChange,
  showSettings,
  showUpgrade,
}: AccountMenuProps) => {
  const { t } = useTranslation(['common', 'auth', 'subscription']);
  const displayName = useUserStore(userProfileSelectors.displayUserName) || t('userPanel.profile');
  const plan = useUserStore(
    (s) => s.subscriptionPlan ?? (s.isUserStateInit ? Plans.Free : undefined),
  );
  const navigate = useWorkspaceAwareNavigate();
  const closeDrawer = useCloseMobileNavDrawer();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const [navigationCount, setNavigationCount] = useState(0);
  const menuKey = useCloseOnNavigate(open, () => setOpen(false));

  const openSettings = (path: string, escape?: boolean) => {
    // Remove the portaled popup before the settings route paints.
    setOpen(false);
    setNavigationCount((count) => count + 1);
    closeDrawer?.();
    navigate(path, { escape });
  };

  const openProfile = () => openSettings('/settings/profile');

  const identity = (
    <span {...stylex.props(styles.avatarRow)}>
      <UserAvatar aria-hidden shape="circle" size={30} title="" />
      <span {...stylex.props(styles.details)}>
        <span {...stylex.props(styles.name)}>{displayName}</span>
        {plan && (
          <span {...stylex.props(styles.plan)}>
            {t(`plans.plan.${plan}.title`, { ns: 'subscription' })}
          </span>
        )}
      </span>
    </span>
  );

  const items: DropdownItem[] = [
    {
      children: [
        {
          extra: <Icon aria-hidden icon={ChevronRight} />,
          key: 'identity',
          label: identity,
          onClick: openProfile,
        },
      ],
      type: 'group',
    },
    { type: 'divider' },
    ...(showUpgrade
      ? [
          {
            icon: Sparkles,
            key: 'upgrade',
            label: t('userPanel.upgradePlan'),
            onClick: () => openSettings('/settings/plans', true),
          },
        ]
      : []),
    {
      icon: Palette,
      key: 'personalization',
      label: t('userPanel.personalization'),
      onClick: () => openSettings('/settings/appearance'),
    },
    {
      icon: UserRound,
      key: 'profile',
      label: t('profile.title', { ns: 'auth' }),
      onClick: openProfile,
    },
    ...(showSettings
      ? [
          {
            icon: Settings2,
            key: 'settings',
            label: t('userPanel.setting'),
            onClick: () => openSettings('/settings'),
          },
        ]
      : []),
    { type: 'divider' },
    {
      children: helpItems,
      icon: CircleHelp,
      key: 'help',
      label: t('userPanel.help'),
      onOpenChange: onHelpOpenChange,
      type: 'submenu',
    },
    {
      danger: true,
      icon: LogOut,
      key: 'logout',
      label: t('signout', { ns: 'auth' }),
      onClick: () => {
        setOpen(false);
        closeDrawer?.();
        void signOut();
      },
    },
  ];

  return (
    <div {...stylex.props(styles.footer)}>
      <DropdownMenu
        iconSpaceMode="group"
        items={items}
        key={`${menuKey}:${navigationCount}`}
        open={open}
        placement="topLeft"
        popupProps={stylex.props(styles.popup)}
        // Keep the leading edge anchored even when it lands inside the collision padding.
        positionerProps={{ collisionAvoidance: { align: 'shift', fallbackAxisSide: 'none' } }}
        onOpenChange={(nextOpen, details) => {
          setOpen(nextOpen);
          if (!nextOpen && details.reason === 'item-press') closeDrawer?.();
        }}
      >
        <Button block data-billboard-anchor="" variant="ghost" {...stylex.props(styles.trigger)}>
          {identity}
          <Icon aria-hidden color={cssVar.colorTextSecondary} icon={ChevronsUpDown} size={14} />
        </Button>
      </DropdownMenu>
    </div>
  );
};

export { AccountMenu };
