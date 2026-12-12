import {
  BrainIcon,
  DatabaseIcon,
  LayoutDashboardIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';

export const adminSections = {
  overview: { icon: LayoutDashboardIcon, segment: '', titleKey: 'admin.systemOverview' },
  users: { icon: UsersIcon, segment: 'users', titleKey: 'admin.userManagement' },
  provider: { icon: BrainIcon, segment: 'provider', titleKey: 'navigation.provider' },
  serviceModel: { icon: SparklesIcon, segment: 'service-model', titleKey: 'admin.serviceModel' },
  database: { icon: DatabaseIcon, segment: 'database', titleKey: 'admin.database' },
} as const;
