import { ActionIcon, type DropdownItem, DropdownMenu, Icon } from '@lobehub/ui';
import { MoreHorizontalIcon, SettingsIcon, SquarePen } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useOverlayDropdownPortalProps } from '@/features/NavPanel/OverlayContainer';
import { useProjectMenuItems } from '@/features/Projects/List/useProjectMenuItems';
import { usePermission } from '@/hooks/usePermission';
import type { ProjectListItem } from '@/store/project';

import { openProjectSettingsModal } from './ProjectSettingsModal';

export const ProjectMenu = ({
  project,
  onStartTopic,
  onDeleted,
}: {
  project: ProjectListItem;
  onStartTopic: () => void;
  onDeleted: () => void;
}) => {
  const { t } = useTranslation(['project', 'topic']);
  const { allowed } = usePermission('create_content');
  const [open, setOpen] = useState(false);
  const portalProps = useOverlayDropdownPortalProps();
  const { deleting, menuItems } = useProjectMenuItems(project, onDeleted);
  const items = [
    {
      disabled: !allowed,
      icon: <Icon icon={SquarePen} />,
      key: 'newTopic',
      label: t('actions.addNewTopic', { ns: 'topic' }),
      onClick: onStartTopic,
    },
    {
      icon: <Icon icon={SettingsIcon} />,
      key: 'settings',
      label: t('settings.title'),
      onClick: () => openProjectSettingsModal(project.id),
    },
    ...menuItems,
  ] satisfies DropdownItem[];

  return (
    <DropdownMenu
      open={open}
      placement="rightTop"
      portalProps={portalProps}
      items={items.map<DropdownItem>((item) => {
        if (!item || !('onClick' in item)) return item;
        return {
          ...item,
          onClick: () => {
            setOpen(false);
            item.onClick?.();
          },
        };
      })}
      onOpenChange={setOpen}
    >
      <ActionIcon
        aria-label={t('list.moreActions')}
        icon={MoreHorizontalIcon}
        loading={deleting}
        size="small"
        title={t('list.moreActions')}
      />
    </DropdownMenu>
  );
};
