'use client';

import { Center, cssVar, Icon, SearchBar, type SearchBarProps } from '@lobehub/ui';
import { SearchIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useNavItemMetrics } from '@/features/NavPanel/density';

type SettingsSearchInputProps = Pick<
  SearchBarProps,
  'onCompositionEnd' | 'onCompositionStart' | 'onInputChange' | 'value'
>;

export const SettingsSearchInput = (props: SettingsSearchInputProps) => {
  const { t } = useTranslation('setting');
  const { gap, iconBox, iconSize, paddingInline } = useNavItemMetrics();
  const label = t('settingsSearch.placeholder');

  return (
    <SearchBar
      allowClear
      aria-label={label}
      placeholder={label}
      // The input's 1px border counts toward the row inset.
      styles={{ input: { columnGap: gap, paddingInline: paddingInline - 1 } }}
      variant="filled"
      prefix={
        <Center width={iconBox}>
          <Icon color={cssVar.colorTextPlaceholder} icon={SearchIcon} size={iconSize} />
        </Center>
      }
      {...props}
    />
  );
};
