import {
  Brain,
  Database,
  Info,
  KeyboardIcon,
  MessagesSquareIcon,
  PaletteIcon,
  Sparkles,
  Trash2,
  UserCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { SettingsTabs } from '@/store/global/initialState';
import { featureFlagsSelectors, useServerConfigStore } from '@/store/serverConfig';

export enum SettingsGroupKey {
  Account = 'account',
  Agent = 'agent',
  Connection = 'connection',
  Data = 'data',
  Resource = 'resource',
  Subscription = 'subscription',
  System = 'system',
}

export interface CategoryItem {
  /** Override the navigation URL. When omitted, Body derives the URL from `key`. */
  href?: string;
  icon: any;
  key: SettingsTabs;
  label: string;
}

export interface CategoryGroup {
  items: CategoryItem[];
  key: SettingsGroupKey;
  title: string;
}

export const useCategory = (): CategoryGroup[] => {
  const { t } = useTranslation('setting');
  const mobile = useServerConfigStore((s) => s.isMobile);
  const { hideDocs, showProvider } = useServerConfigStore(featureFlagsSelectors);
  const accountItems: CategoryItem[] = [
    { icon: UserCircle, key: SettingsTabs.Profile, label: t('group.profile') },
    { icon: PaletteIcon, key: SettingsTabs.Appearance, label: t('tab.appearance') },
    { icon: MessagesSquareIcon, key: SettingsTabs.Conversation, label: t('tab.conversation') },
  ];
  if (!mobile)
    accountItems.push({ icon: KeyboardIcon, key: SettingsTabs.Hotkey, label: t('tab.hotkey') });
  const agentItems: CategoryItem[] = [];
  if (showProvider)
    agentItems.push({ icon: Brain, key: SettingsTabs.Provider, label: t('tab.provider') });
  agentItems.push({ icon: Sparkles, key: SettingsTabs.ServiceModel, label: t('tab.serviceModel') });
  const groups: CategoryGroup[] = [
    { key: SettingsGroupKey.Account, title: t('group.common'), items: accountItems },
    { key: SettingsGroupKey.Agent, title: t('group.aiConfig'), items: agentItems },
    {
      key: SettingsGroupKey.Data,
      title: t('group.data'),
      items: [
        { icon: Database, key: SettingsTabs.Storage, label: t('tab.storage') },
        { icon: Trash2, key: SettingsTabs.Trash, label: t('tab.trash') },
      ],
    },
  ];
  if (!hideDocs)
    groups.push({
      key: SettingsGroupKey.System,
      title: t('group.systemDeveloper'),
      items: [{ icon: Info, key: SettingsTabs.About, label: t('tab.about') }],
    });
  return groups;
};
