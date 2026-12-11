import { ActionIcon, type DropdownItem, DropdownMenu, Icon } from '@lobehub/ui';
import { Check, ListFilter } from 'lucide-react';
import { memo } from 'react';

import { useSortDropdown } from './useSortDropdown';

const SortDropdown = memo(
  ({ extraItems, label }: { extraItems?: DropdownItem[]; label?: string }) => {
    const { currentSortLabel, menuItems } = useSortDropdown();
    const items = menuItems.map<DropdownItem>((item) => {
      if (item.type === 'divider') return item;

      return {
        ...item,
        children: item.children.map(({ checked, ...props }) => ({
          ...props,
          icon: checked ? <Icon icon={Check} /> : <div />,
        })),
      };
    });

    return (
      <DropdownMenu items={extraItems ? [...items, ...extraItems] : items}>
        <ActionIcon
          aria-label={label ?? currentSortLabel}
          icon={ListFilter}
          size={label ? { blockSize: 44, size: 20 } : 'small'}
          title={label ?? currentSortLabel}
        />
      </DropdownMenu>
    );
  },
);

SortDropdown.displayName = 'SortDropdown';

export { SortDropdown };
