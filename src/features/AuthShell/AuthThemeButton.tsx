'use client';

import { ActionIcon, DropdownMenu, type DropdownMenuProps, Icon } from '@lobehub/ui';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme as useNextThemesTheme } from 'next-themes';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

const themeIcons = {
  dark: Moon,
  light: Sun,
  system: Monitor,
} as const;

const AuthThemeButton = memo<{ className?: string; size?: number }>((props) => {
  const { t } = useTranslation('auth');
  const { setTheme, theme } = useNextThemesTheme();

  const items = useMemo<DropdownMenuProps['items']>(
    () => [
      {
        icon: <Icon icon={themeIcons.system} />,
        key: 'system',
        label: t('appearance.system'),
        onClick: () => setTheme('system'),
      },
      {
        icon: <Icon icon={themeIcons.light} />,
        key: 'light',
        label: t('appearance.light'),
        onClick: () => setTheme('light'),
      },
      {
        icon: <Icon icon={themeIcons.dark} />,
        key: 'dark',
        label: t('appearance.dark'),
        onClick: () => setTheme('dark'),
      },
    ],
    [setTheme, t],
  );

  return (
    <DropdownMenu items={items}>
      <ActionIcon
        aria-label={t('appearance.label')}
        className={props.className}
        icon={themeIcons[(theme as 'dark' | 'light' | 'system') || 'system']}
        size={{ blockSize: 32, size: props.size ?? 16 }}
      />
    </DropdownMenu>
  );
});

AuthThemeButton.displayName = 'AuthThemeButton';

export { AuthThemeButton };
