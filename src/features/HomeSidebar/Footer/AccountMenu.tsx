import { Plans } from '@lobechat/types';
import { type DropdownItem, Icon } from '@lobehub/ui';
import {
  ChevronRight,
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
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useCloseOnNavigate } from '@/hooks/useCloseOnNavigate';
import { useSignOut } from '@/hooks/useSignOut';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { SidebarAccountIdentity, SidebarAccountMenu } from './SidebarAccountMenu';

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
    <SidebarAccountIdentity
      displayName={displayName}
      subtitle={plan && t(`plans.plan.${plan}.title`, { ns: 'subscription' })}
    />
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
    <SidebarAccountMenu
      identity={identity}
      items={items}
      menuKey={`${menuKey}:${navigationCount}`}
      open={open}
      onOpenChange={(nextOpen, details) => {
        setOpen(nextOpen);
        if (!nextOpen && details.reason === 'item-press') closeDrawer?.();
      }}
    />
  );
};

export { AccountMenu };
