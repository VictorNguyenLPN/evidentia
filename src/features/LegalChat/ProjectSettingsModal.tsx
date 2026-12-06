import { createModal, Flexbox } from '@lobehub/ui';
import { t } from 'i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { useCanManageProject } from '@/features/Projects/useCanManageProject';
import { ProjectProfileSettings } from '@/features/Projects/WorkingDirectories/GeneralSettings';
import { useCurrentProjectDetail, useProjectStore } from '@/store/project';

export const ProjectSettingsContent = ({ projectId }: { projectId: string }) => {
  const sync = useProjectStore((s) => s.useFetchProjectDetail)(projectId);
  const detail = useCurrentProjectDetail(projectId);
  const canManage = useCanManageProject();

  return (
    <AsyncBoundary
      data={detail}
      error={sync.error}
      isLoading={!detail && !sync.error}
      onRetry={sync.revalidate}
    >
      {detail && (
        <Flexbox padding={16}>
          <fieldset disabled={!canManage} style={{ border: 0, margin: 0, minWidth: 0, padding: 0 }}>
            <ProjectProfileSettings key={detail.project.id} project={detail.project} />
          </fieldset>
        </Flexbox>
      )}
    </AsyncBoundary>
  );
};

export const openProjectSettingsModal = (projectId: string) =>
  createModal({
    content: <ProjectSettingsContent projectId={projectId} />,
    footer: null,
    title: t('settings.title', { ns: 'project' }),
    width: 640,
    styles: { content: { padding: 0, maxHeight: '80vh', overflow: 'auto' } },
  });
