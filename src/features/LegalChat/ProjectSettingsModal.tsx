import { createModal } from '@lobehub/ui';
import { t } from 'i18next';

import { dynamicContent } from '@/components/Loading/dynamicContent';

import { CreateLegalProjectContent } from './CreateProjectModal';

const ProjectSettingsContent = dynamicContent(() =>
  import('./ProjectSettingsContent').then((module) => ({ default: module.ProjectSettingsContent })),
);

export const openProjectSettingsModal = (projectId?: string) =>
  createModal({
    content: projectId ? (
      <ProjectSettingsContent projectId={projectId} />
    ) : (
      <CreateLegalProjectContent />
    ),
    footer: null,
    title: t('settings.title', { ns: 'project' }),
    width: 640,
  });
