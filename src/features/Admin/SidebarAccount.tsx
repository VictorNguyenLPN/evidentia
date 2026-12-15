import { toast } from '@lobehub/ui';
import { ChevronLeftIcon, LogOutIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  SidebarAccountIdentity,
  SidebarAccountMenu,
} from '@/features/HomeSidebar/Footer/SidebarAccountMenu';
import { signOut } from '@/libs/better-auth/authClient';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

export const AdminSidebarAccount = () => {
  const { t } = useTranslation(['common', 'auth']);
  const displayName = useUserStore(userProfileSelectors.displayUserName) || t('userPanel.profile');
  const [signingOut, setSigningOut] = useState(false);

  const logout = async () => {
    setSigningOut(true);
    try {
      const { error } = await signOut();
      if (error) throw error;
      window.location.assign('/signin');
    } catch {
      toast.error(t('operationFailed'));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <SidebarAccountMenu
      identity={<SidebarAccountIdentity displayName={displayName} subtitle={t('admin.title')} />}
      items={[
        {
          icon: ChevronLeftIcon,
          key: 'home',
          label: t('navigation.backToHome'),
          onClick: () => window.location.assign(import.meta.env.VITE_ADMIN_MAIN_ORIGIN),
        },
        {
          danger: true,
          disabled: signingOut,
          icon: LogOutIcon,
          key: 'logout',
          label: t('auth:signout'),
          onClick: () => void logout(),
        },
      ]}
    />
  );
};
