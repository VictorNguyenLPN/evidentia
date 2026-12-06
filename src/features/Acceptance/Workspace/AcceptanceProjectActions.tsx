'use client';

import type { DropdownItem } from '@lobehub/ui';
import Icon from '@lobehub/ui/es/Icon/index';
import { Eye, Plus } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { openCreateProjectModal } from '@/features/Projects/CreateProjectModal';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';

export const getAcceptanceProjectActionTypes = (projectId?: string) =>
  projectId ? (['viewProject', 'divider', 'createProject'] as const) : (['createProject'] as const);

/** Project actions injected into the acceptance list overflow menu. */
export const useAcceptanceProjectActionItems = () => {
  const { t } = useTranslation('verify');
  const navigate = useWorkspaceAwareNavigate();

  return useCallback(
    (projectId?: string): DropdownItem[] =>
      getAcceptanceProjectActionTypes(projectId).map((action) => {
        if (action === 'divider') return { type: 'divider' };

        return action === 'viewProject'
          ? {
              icon: <Icon icon={Eye} />,
              key: action,
              label: t('acceptance.workspace.groups.viewProject'),
              onClick: () => navigate(`/project/${projectId}`),
            }
          : {
              icon: <Icon icon={Plus} />,
              key: action,
              label: t('acceptance.workspace.groups.createProject'),
              onClick: () => openCreateProjectModal(),
            };
      }),
    [navigate, t],
  );
};
