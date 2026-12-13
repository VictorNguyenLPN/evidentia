'use client';

import type { FavoriteItem as FavoriteItemType } from '@lobechat/types';
import { ActionIcon, type DropdownItem, Icon, toast } from '@lobehub/ui';
import { StarOffIcon, XIcon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { parsePath } from 'react-router';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { favoriteNavigationPath, toFavoritePath } from '@/features/Favorites/path';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { useActiveLocation } from '@/hooks/useActiveLocation';
import { useHomeStore } from '@/store/home';

import { FavoriteItemIcon } from './FavoriteItemIcon';
import { useFavoriteItemTitle } from './useFavoriteItemTitle';

const FavoriteItem = memo<{ item: FavoriteItemType }>(({ item }) => {
  const { t } = useTranslation('common');
  const title = useFavoriteItemTitle(item);
  const removeFavorite = useHomeStore((s) => s.removeFavorite);
  const workspaceSlug = useActiveWorkspaceSlug();
  const location = useActiveLocation();
  const path = favoriteNavigationPath(item, workspaceSlug);
  const target = parsePath(path);
  const currentQuery = new URLSearchParams(location.search);
  const active =
    toFavoritePath(target.pathname || '/', workspaceSlug) ===
      toFavoritePath(location.pathname, workspaceSlug) &&
    Array.from(new URLSearchParams(target.search)).every(([key, value]) =>
      currentQuery.getAll(key).includes(value),
    );

  const remove = () => {
    removeFavorite(item.type, item.targetId).catch((error) => {
      console.error('[favorite] remove failed', error);
      toast.error(t('favorite.updateError'));
    });
  };

  const menuItems = (): DropdownItem[] => [
    {
      icon: <Icon icon={StarOffIcon} />,
      key: 'removeFavorite',
      label: t('favorite.remove'),
      onClick: remove,
    },
  ];

  return (
    <WorkspaceLink
      aria-current={active ? 'page' : undefined}
      reloadDocument={target.pathname?.startsWith('/share/file/')}
      to={path}
    >
      <NavItem
        active={active}
        contextMenuItems={menuItems}
        icon={<FavoriteItemIcon item={item} />}
        title={title}
        actions={() => (
          <ActionIcon
            aria-label={t('favorite.remove')}
            icon={XIcon}
            size={'small'}
            style={{ flex: 'none' }}
            title={t('favorite.remove')}
            onClick={remove}
          />
        )}
      />
    </WorkspaceLink>
  );
});

FavoriteItem.displayName = 'FavoriteItem';

export { FavoriteItem };
