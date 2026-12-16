import { Button, createModal, ModalFooter, useModalContext } from '@lobehub/ui';
import { t } from 'i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { ModalBody } from '@/components/ModalLayout';
import { useCanManageProject } from '@/features/Projects/useCanManageProject';
import { ProjectProfileSettings } from '@/features/Projects/WorkingDirectories/GeneralSettings';
import { useCurrentProjectDetail, useProjectStore } from '@/store/project';

import { CreateLegalProjectContent } from './CreateProjectModal';

export const ProjectSettingsContent = ({ projectId }: { projectId: string }) => {
  const { close } = useModalContext();
  const sync = useProjectStore((s) => s.useFetchProjectDetail)(projectId);
  const detail = useCurrentProjectDetail(projectId);
  const canManage = useCanManageProject();

  return (
    <>
      <ModalBody>
        <AsyncBoundary
          data={detail}
          error={sync.error}
          isLoading={!detail && !sync.error}
          onRetry={sync.revalidate}
        >
          {detail && (
            <fieldset
              disabled={!canManage}
              style={{ border: 0, margin: 0, minWidth: 0, padding: 0 }}
            >
              <ProjectProfileSettings key={detail.project.id} project={detail.project} />
            </fieldset>
          )}
        </AsyncBoundary>
      </ModalBody>
      <ModalFooter>
        <Button onClick={close}>{t('close', { ns: 'common' })}</Button>
      </ModalFooter>
    </>
  );
};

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
