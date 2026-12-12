import { BrainIcon, DatabaseIcon, LayoutDashboardIcon, UsersIcon } from 'lucide-react';

export const adminSections = {
  overview: { icon: LayoutDashboardIcon, segment: '', titleKey: 'admin.systemOverview' },
  users: { icon: UsersIcon, segment: 'users', titleKey: 'admin.userManagement' },
  provider: { icon: BrainIcon, segment: 'provider', titleKey: 'navigation.provider' },
  database: { icon: DatabaseIcon, segment: 'database', titleKey: 'admin.databaseManagement' },
} as const;
