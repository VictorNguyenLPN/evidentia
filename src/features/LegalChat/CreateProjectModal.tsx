import { Button, Flexbox, Input, ModalFooter, TextArea, useModalContext } from '@lobehub/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ModalBody } from '@/components/ModalLayout';
import { SettingCard } from '@/components/SettingCard';
import { reserveProjectIds } from '@/features/Projects/createProjectForm';
import { ProjectAvatarField } from '@/features/Projects/ProjectAvatarField';
import { ProjectIconPicker } from '@/features/Projects/WorkingDirectories/ProjectIconPicker';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { useProjectStore } from '@/store/project';

import { legalChatPath } from './navigation';

export const CreateLegalProjectContent = () => {
  const { t } = useTranslation(['project', 'common']);
  const { close } = useModalContext();
  const [{ projectId }] = useState(reserveProjectIds);
  const navigate = useWorkspaceAwareNavigate();
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const createProject = useProjectStore((s) => s.createProject);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatar, setAvatar] = useState<string>();
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);
  const submit = async () => {
    if (!name.trim() || !agentId || submitting.current || avatarUploading) return;
    submitting.current = true;
    setPending(true);
    setError(undefined);
    try {
      const project = await createProject({
        avatar,
        coordinatorAgentId: agentId,
        description: description.trim() || undefined,
        id: projectId,
        name: name.trim(),
      });
      close();
      navigate(legalChatPath({ projectId: project.id }));
    } catch (cause) {
      setError(cause);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };
  return (
    <>
      <ModalBody>
        <Flexbox gap={16}>
          <SettingCard title={t('create.nameLabel')}>
            <ProjectAvatarField
              avatar={avatar}
              disabled={pending}
              id={projectId}
              name={name}
              onChange={setAvatar}
              onUploadingChange={setAvatarUploading}
            >
              <Input
                autoFocus
                aria-label={t('create.nameLabel')}
                disabled={pending}
                maxLength={255}
                placeholder={t('create.namePlaceholder')}
                value={name}
                onChange={(event) => setName(event.target.value)}
                onPressEnter={() => void submit()}
              />
            </ProjectAvatarField>
          </SettingCard>
          <SettingCard title={t('settings.icon')}>
            <ProjectIconPicker
              avatar={avatar}
              busy={pending || avatarUploading}
              onDraftChange={setAvatar}
            />
          </SettingCard>
          <SettingCard title={t('settings.description')}>
            <TextArea
              aria-label={t('settings.description')}
              autoSize={{ maxRows: 8, minRows: 3 }}
              disabled={pending}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </SettingCard>
          {error !== undefined && <AsyncError error={error} onRetry={() => void submit()} />}
        </Flexbox>
      </ModalBody>
      <ModalFooter>
        <Button disabled={pending} onClick={close}>
          {t('cancel', { ns: 'common' })}
        </Button>
        <Button
          disabled={!name.trim() || !agentId || avatarUploading || pending}
          loading={pending}
          type="primary"
          onClick={() => void submit()}
        >
          {t('create.action')}
        </Button>
      </ModalFooter>
    </>
  );
};
