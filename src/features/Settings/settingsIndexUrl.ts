import { getTabUrl } from '@/features/SettingsSearch';
import { SettingsTabs } from '@/store/global/initialState';

import { type CategoryGroup } from './hooks/useCategory';

/**
 * Where `/settings` lands: the first in-section tab in the unified settings
 * list, falling back to Profile when no tab is available.
 */
export const getSettingsIndexUrl = (groups: Pick<CategoryGroup, 'items'>[]): string => {
  const firstTab = groups.flatMap((group) => group.items).find((item) => !item.href)?.key;

  return getTabUrl(firstTab ?? SettingsTabs.Profile);
};
