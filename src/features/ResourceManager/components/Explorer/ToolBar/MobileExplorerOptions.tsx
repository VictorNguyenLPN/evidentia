import type { DropdownItem } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { useResourceManagerStore } from '@/features/ResourceManager/store';
import {
  canFilterResourceSource,
  getResourceSourceFilter,
} from '@/features/ResourceManager/store/selectors';

import { SortDropdown } from './SortDropdown';
import { SOURCE_FILTER_OPTIONS } from './SourceFilter';
import { useViewSwitcherItems } from './ViewSwitcher';

export const MobileExplorerOptions = () => {
  const { t } = useTranslation(['common', 'components']);
  const [canFilter, activeFilter, setSourceFilter] = useResourceManagerStore((state) => [
    canFilterResourceSource(state),
    getResourceSourceFilter(state),
    state.setSourceFilter,
  ]);
  const { menuItems } = useViewSwitcherItems();
  const extraItems: DropdownItem[] = [{ type: 'divider' }, ...menuItems];
  if (canFilter)
    extraItems.push(
      { type: 'divider' },
      ...SOURCE_FILTER_OPTIONS.map(({ key, labelKey }): DropdownItem => ({
        type: 'checkbox',
        checked: activeFilter === key,
        closeOnClick: true,
        key,
        label: t(labelKey as never, { ns: 'components' }),
        onCheckedChange: () => setSourceFilter(key),
      })),
    );

  return <SortDropdown extraItems={extraItems} label={t('more')} />;
};
