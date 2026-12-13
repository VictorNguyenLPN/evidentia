'use client';

import type { FavoriteType } from '@lobechat/types';
import { stripFileNameIndex } from '@lobechat/utils/fileName';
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
  ScaleIcon,
  TargetIcon,
  UsersIcon,
} from 'lucide-react';
import { memo } from 'react';

import { Avatar } from '@/components/Avatar';
import { FileIcon } from '@/components/FileIcon';

const TYPE_ICONS: Record<Exclude<FavoriteType, 'file' | 'topic'>, LucideIcon> = {
  agent: BotIcon,
  dashboard: LayoutDashboardIcon,
  goal: TargetIcon,
  group: UsersIcon,
  legalDocument: ScaleIcon,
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
  if (type === 'topic') return null;
  if (icon) return <Avatar avatar={icon} shape={'square'} size={size + 2} title={title} />;

  if (type === 'file') {
    const name = stripFileNameIndex(title || '');
    return name.includes('.') ? (
      <FileIcon fileName={name} size={size} />
    ) : (
      <Icon
        aria-hidden
        icon={FileTextIcon}
        size={size}
        style={{ color: cssVar.colorTextDescription }}
      />
    );
  }

  return (
    <Icon
      aria-hidden
      icon={TYPE_ICONS[type]}
      size={size}
      style={{ color: cssVar.colorTextDescription }}
    />
  );
});

FavoriteIcon.displayName = 'FavoriteIcon';

export { FavoriteIcon };
