import { copyToClipboard, type DropdownItem, Icon, toast } from '@lobehub/ui';
import { Link2, SettingsIcon, TrashIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { createDeleteProjectModal } from '@/features/Projects/DeleteProjectModal';
import { useCanManageProject } from '@/features/Projects/useCanManageProject';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useAppOrigin } from '@/hooks/useAppOrigin';
import { useProjectStore } from '@/store/project';
import type { ProjectListItem } from '@/store/project/store';

export const useProjectMenuItems = (
  project: ProjectListItem,
  {
    onDeleted,
    onOpenSettings,
    path,
  }: { onDeleted?: () => void; onOpenSettings?: () => void; path?: string } = {},
) => {
  const { t } = useTranslation(['project', 'common']);
  const [deleting, setDeleting] = useState(false);
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const canManage = useCanManageProject();
  const navigate = useWorkspaceAwareNavigate();
  const workspaceSlug = useActiveWorkspaceSlug();
  const origin = useAppOrigin();
  const projectPath = `/project/${project.slug ?? project.id}`;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteProject(project.id);
    } catch (error) {
      // On success the row unmounts, so only a failure re-enables it.
      setDeleting(false);
      throw error;
    }
    onDeleted?.();
    toast.success(t('list.deleteSuccess', { name: project.name }));
  };

  const menuItems = [
    {
      icon: <Icon icon={SettingsIcon} />,
      key: 'settings',
      label: t('settings.title'),
      onClick: onOpenSettings ?? (() => navigate(`${projectPath}/settings/general`)),
    },
    {
      icon: <Icon icon={Link2} />,
      key: 'copyLink',
      label: t('list.copyLink'),
      onClick: async () => {
        try {
          await copyToClipboard(
            `${origin}${buildWorkspaceAwarePath(path ?? projectPath, workspaceSlug)}`,
          );
          toast.success(t('copySuccess', { ns: 'common' }));
        } catch {
          toast.error(t('copyFail', { ns: 'common' }));
        }
      },
    },
    ...(canManage
      ? [
          { type: 'divider' as const },
          {
            danger: true,
            icon: <Icon icon={TrashIcon} />,
            key: 'delete',
            label: t('list.deleteAction'),
            onClick: () => {
              createDeleteProjectModal({
                onConfirm: handleDelete,
                project: { id: project.id, name: project.name },
              });
            },
          },
        ]
      : []),
  ] satisfies DropdownItem[];

  return { deleting, menuItems };
};
