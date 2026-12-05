import { createElement } from 'react';

import { SettingsChunkSkeleton } from '@/components/Skeleton/Settings/Page';
import { dynamic } from '@/libs/next/dynamic';
import { SettingsTabs } from '@/store/global/initialState';

const loading = (_debugId: string) => () => createElement(SettingsChunkSkeleton);

export const componentMap = {
  [SettingsTabs.Advanced]: dynamic(() => import('../advanced').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Advanced'),
  }),
  [SettingsTabs.Labs]: dynamic(() => import('../labs').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Labs'),
  }),
  [SettingsTabs.Appearance]: dynamic(
    () => import('../appearance').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > Appearance'),
    },
  ),
  [SettingsTabs.Conversation]: dynamic(
    () => import('../conversation').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > Conversation'),
    },
  ),
  [SettingsTabs.Provider]: dynamic(() => import('../provider').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Provider'),
  }),
  [SettingsTabs.ServiceModel]: dynamic(
    () => import('../service-model').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > ServiceModel'),
    },
  ),
  [SettingsTabs.Memory]: dynamic(() => import('../memory').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Memory'),
  }),
  [SettingsTabs.Notification]: dynamic(
    () => import('@/business/client/BusinessSettingPages/Notification'),
    {
      loading: loading('Settings > Notification'),
    },
  ),
  [SettingsTabs.About]: dynamic(() => import('../about').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > About'),
  }),
  [SettingsTabs.Hotkey]: dynamic(() => import('../hotkey').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Hotkey'),
  }),
  [SettingsTabs.Proxy]: dynamic(() => import('../proxy').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Proxy'),
  }),
  [SettingsTabs.SystemTools]: dynamic(
    () => import('../system-tools').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > SystemTools'),
    },
  ),
  [SettingsTabs.Storage]: dynamic(() => import('../storage').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Storage'),
  }),
  [SettingsTabs.Trash]: dynamic(() => import('../trash').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Trash'),
  }),
  [SettingsTabs.Devices]: dynamic(() => import('../devices').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Devices'),
  }),
  [SettingsTabs.Environments]: dynamic(
    () => import('../environments').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > Environments'),
    },
  ),
  [SettingsTabs.SubscriptionAccounts]: dynamic(
    () => import('../subscription-accounts').then((m) => ({ default: m.SubscriptionAccounts })),
    {
      loading: loading('Settings > Subscription Accounts'),
    },
  ),
  [SettingsTabs.Labels]: dynamic(
    () => import('../labels').then((m) => ({ default: m.LabelsSetting })),
    {
      loading: loading('Settings > Labels'),
    },
  ),
  // Profile related tabs
  [SettingsTabs.Profile]: dynamic(
    () => import('../profile').then((m) => ({ default: m.ProfileSetting })),
    {
      loading: loading('Settings > Profile'),
    },
  ),
  [SettingsTabs.Stats]: dynamic(
    () => import('../stats').then((m) => ({ default: m.StatsSetting })),
    {
      loading: loading('Settings > Stats'),
    },
  ),
  [SettingsTabs.Usage]: dynamic(() => import('@/business/client/BusinessSettingPages/Usage'), {
    loading: loading('Settings > Usage'),
  }),
  [SettingsTabs.APIKey]: dynamic(() => import('../apikey').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > APIKey'),
  }),
  [SettingsTabs.OAuthApps]: dynamic(
    () => import('../oauth-apps').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > OAuthApps'),
    },
  ),
  [SettingsTabs.Creds]: dynamic(() => import('../creds').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Creds'),
  }),
  [SettingsTabs.Security]: dynamic(() => import('../security').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Security'),
  }),
  [SettingsTabs.Automations]: dynamic(
    () => import('../automations').then((m) => ({ default: m.Page })),
    {
      loading: loading('Settings > Automations'),
    },
  ),
  [SettingsTabs.Webhooks]: dynamic(() => import('../webhooks').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Webhooks'),
  }),
  [SettingsTabs.Tools]: dynamic(() => import('../tools').then((m) => ({ default: m.Page })), {
    loading: loading('Settings > Tools'),
  }),

  [SettingsTabs.Plans]: dynamic(() => import('@/business/client/BusinessSettingPages/Plans'), {
    loading: loading('Settings > Plans'),
  }),
  [SettingsTabs.CodingPlans]: dynamic(
    () => import('@/business/client/BusinessSettingPages/CodingPlans'),
    {
      loading: loading('Settings > CodingPlans'),
    },
  ),
  [SettingsTabs.Credits]: dynamic(() => import('@/business/client/BusinessSettingPages/Credits'), {
    loading: loading('Settings > Credits'),
  }),
  [SettingsTabs.Billing]: dynamic(() => import('@/business/client/BusinessSettingPages/Billing'), {
    loading: loading('Settings > Billing'),
  }),
  [SettingsTabs.Referral]: dynamic(
    () => import('@/business/client/BusinessSettingPages/Referral'),
    {
      loading: loading('Settings > Referral'),
    },
  ),
};
