import {
  BrainIcon,
  ClipboardListIcon,
  DatabaseIcon,
  HistoryIcon,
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
  operations: { icon: ClipboardListIcon, segment: 'operations', titleKey: 'admin.operations' },
  auditLog: { icon: HistoryIcon, segment: 'audit-log', titleKey: 'admin.auditLog' },
} as const;
