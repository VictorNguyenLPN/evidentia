import { ActionIcon, type DropdownItem, DropdownMenu, Icon, toast } from '@lobehub/ui';
import { MoreHorizontalIcon, Pin, PinOff, SquarePen } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useOverlayDropdownPortalProps } from '@/features/NavPanel/OverlayContainer';
import { useProjectMenuItems } from '@/features/Projects/List/useProjectMenuItems';
import { usePermission } from '@/hooks/usePermission';
import { type ProjectListItem, useProjectStore } from '@/store/project';

import { legalChatPath } from './navigation';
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
  const [pinning, setPinning] = useState(false);
  const portalProps = useOverlayDropdownPortalProps();
  const { deleting, menuItems } = useProjectMenuItems(project, {
    onDeleted,
    onOpenSettings: () => openProjectSettingsModal(project.id),
    path: legalChatPath({ projectId: project.id }),
  });
  const updateProject = useProjectStore((s) => s.updateProject);
  const pinned = !!project.pinnedAt;
  const togglePin = async () => {
    setPinning(true);
    try {
      await updateProject(project.id, { pinned: !pinned });
    } catch {
      toast.error(t('settings.saveFailed'));
    } finally {
      setPinning(false);
    }
  };
  const items = [
    {
      disabled: !allowed,
      icon: <Icon icon={SquarePen} />,
      key: 'newTopic',
      label: t('management.actions.newChat', { ns: 'topic' }),
      onClick: onStartTopic,
    },
    {
      disabled: !allowed || pinning,
      icon: <Icon icon={pinned ? PinOff : Pin} />,
      key: 'pinProject',
      label: t(pinned ? 'actions.unpin' : 'actions.pin', { ns: 'topic' }),
      onClick: togglePin,
    },
    { type: 'divider' as const },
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
        aria-description={project.name}
        aria-label={t('list.moreActions')}
        icon={MoreHorizontalIcon}
        loading={deleting}
        size="small"
        title={t('list.moreActions')}
      />
    </DropdownMenu>
  );
};
