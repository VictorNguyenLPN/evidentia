'use client';

import type { FavoriteType } from '@lobechat/types';
import { cssVar, Icon } from '@lobehub/ui';
import {
  BotIcon,
  FileTextIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  LinkIcon,
  ListTodoIcon,
  type LucideIcon,
  PackageIcon,
  StarIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react';
import { memo } from 'react';

import { Avatar } from '@/components/Avatar';

const TYPE_ICONS: Record<Exclude<FavoriteType, 'topic'>, LucideIcon> = {
  agent: BotIcon,
  dashboard: LayoutDashboardIcon,
  goal: TargetIcon,
  group: UsersIcon,
  library: LibraryBigIcon,
  page: FileTextIcon,
  project: PackageIcon,
  route: LinkIcon,
  task: ListTodoIcon,
};

interface FavoriteIconProps {
  /** Emoji or avatar URL snapshot; falls back to the type icon. */
  icon?: string | null;
  size?: number;
  title?: string;
  type: FavoriteType;
}

const FavoriteIcon = memo<FavoriteIconProps>(({ icon, size = 16, title, type }) => {
  if (type === 'topic')
    return <Icon aria-hidden color={cssVar.gold} fill={cssVar.gold} icon={StarIcon} size={size} />;
  if (icon) return <Avatar avatar={icon} shape={'square'} size={size + 2} title={title} />;

  return (
    <Icon icon={TYPE_ICONS[type]} size={size} style={{ color: cssVar.colorTextDescription }} />
  );
});

FavoriteIcon.displayName = 'FavoriteIcon';

export { FavoriteIcon };
