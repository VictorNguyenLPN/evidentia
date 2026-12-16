import { type DropdownItem } from '@lobehub/ui';
import { ActionIcon, DropdownMenu } from '@lobehub/ui';
import { MoreHorizontalIcon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

interface ActionsProps {
  dropdownMenu: DropdownItem[];
}

const Actions = memo<ActionsProps>(({ dropdownMenu }) => {
  const { t } = useTranslation('common');
  return (
    <DropdownMenu items={dropdownMenu}>
      <ActionIcon
        aria-label={t('more')}
        icon={MoreHorizontalIcon}
        size="small"
        style={{ flex: 'none' }}
      />
    </DropdownMenu>
  );
});

export { Actions };
