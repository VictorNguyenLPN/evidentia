'use client';

import { HotkeyEnum } from '@lobechat/const/hotkeys';
import { ActionIcon, type ActionIconSize, cssVar } from '@lobehub/ui';
import { StarIcon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useHotkeyById } from '@/hooks/useHotkeys/useHotkeyById';
import { useUserStore } from '@/store/user';
import { settingsSelectors } from '@/store/user/selectors';
import { useHeaderActionSize } from '@/styles/density';

import { useOwnsFavoriteHotkey } from './hotkeyOwner';
import { type FavoriteTarget, useFavoriteToggle } from './useFavoriteToggle';

interface FavoriteButtonProps extends FavoriteTarget {
  enableHotkey?: boolean;
  outdent?: boolean;
  size?: ActionIconSize;
}

const FavoriteHotkey = ({ toggle }: { toggle: () => Promise<void> }) => {
  const ownsHotkey = useOwnsFavoriteHotkey();
  useHotkeyById(HotkeyEnum.ToggleFavorite, () => void toggle(), {
    enableOnFormTags: false,
    enabled: ownsHotkey,
  });
  return null;
};

/**
 * Adds an item to sidebar Favorites. Catalogue buttons leave hotkey ownership to headers.
 */
const FavoriteButton = memo<FavoriteButtonProps>(
  ({ enableHotkey = true, outdent, size, ...target }) => {
    const { t } = useTranslation('common');
    const headerActionSmallSize = useHeaderActionSize(true);
    const { isFavorite, isReady, toggle } = useFavoriteToggle(target);
    const hotkey = useUserStore(settingsSelectors.getHotkeyById(HotkeyEnum.ToggleFavorite));

    const label = t(isFavorite ? 'favorite.remove' : 'favorite.add');

    return (
      <>
        <ActionIcon
          aria-label={label}
          aria-pressed={isFavorite}
          color={isFavorite ? cssVar.colorWarning : undefined}
          disabled={!isReady}
          fill={isFavorite ? cssVar.colorWarning : 'none'}
          icon={StarIcon}
          outdent={outdent}
          size={size ?? headerActionSmallSize}
          title={label}
          tooltipProps={{ hotkey: enableHotkey ? hotkey : undefined, placement: 'bottom' }}
          onClick={() => void toggle()}
        />
        {enableHotkey && <FavoriteHotkey toggle={toggle} />}
      </>
    );
  },
);

FavoriteButton.displayName = 'FavoriteButton';

export { FavoriteButton };
