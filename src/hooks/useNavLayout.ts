import { ShieldCheckIcon, SquarePen } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getRouteById } from '@/config/routes';
import { hasAdminRole, useSession } from '@/libs/better-auth/authClient';
import { SidebarTabKey } from '@/store/global/initialState';
import { featureFlagsSelectors, useServerConfigStore } from '@/store/serverConfig';

export interface NavItem {
  /** First path segment that marks this item active, when it differs from `key`. */
  activeTab?: string;
  additionalActiveTabs?: string[];
  hidden?: boolean;
  icon: any;
  isNew?: boolean;
  key: string;
  onClick?: () => void;
  title: string;
  url?: string;
}

export interface NavLayout {
  bottomMenuItems: NavItem[];
  footer: {
    hideGitHub: boolean;
    layout: 'expanded' | 'compact';
    showEvalEntry: boolean;
    showSettingsEntry: boolean;
  };
  topNavItems: NavItem[];
  userPanel: {
    showDataImporter: boolean;
    showMemory: boolean;
  };
}

export const useNavLayout = (): NavLayout => {
  const { t } = useTranslation(['common', 'chat', 'topic']);
  const { hideGitHub } = useServerConfigStore(featureFlagsSelectors);
  const { data: session, error } = useSession();

  const topNavItems: NavItem[] = [
    {
      icon: SquarePen,
      key: SidebarTabKey.Home,
      title: t('actions.addNewTopic', { ns: 'topic' }),
      url: '/',
    },
    ...(
      [
        [SidebarTabKey.Public, 'navigation.publicLaws'],
        [SidebarTabKey.Private, 'navigation.privateLibrary'],
      ] as const
    ).map(([key, titleKey]) => {
      const { icon, path } = getRouteById(key)!;
      return { icon, key, title: t(titleKey), url: path };
    }),
  ];
  if (!error && hasAdminRole(session?.user.role)) {
    topNavItems.push({
      icon: ShieldCheckIcon,
      key: SidebarTabKey.Admin,
      title: t('admin.title'),
      url: '/admin',
    });
  }
  const bottomMenuItems: NavItem[] = [];

  const footer = useMemo(
    () => ({
      hideGitHub: !!hideGitHub,
      layout: 'compact' as const,
      showEvalEntry: false,
      showSettingsEntry: true,
    }),
    [hideGitHub],
  );

  const userPanel = useMemo(
    () => ({
      showDataImporter: false,
      // Memory is reached through Settings; keep the user dropdown focused on
      // account / settings.
      showMemory: false,
    }),
    [],
  );

  return { bottomMenuItems, footer, topNavItems, userPanel };
};
