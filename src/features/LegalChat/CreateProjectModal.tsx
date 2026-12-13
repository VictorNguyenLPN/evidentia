import { Button, createModal, Input, ModalFooter, useModalContext } from '@lobehub/ui';
import { t as translate } from 'i18next';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { useAgentStore } from '@/store/agent';
import { builtinAgentSelectors } from '@/store/agent/selectors';
import { useProjectStore } from '@/store/project';

import { legalChatPath } from './navigation';

export const CreateLegalProjectContent = () => {
  const { t } = useTranslation(['project', 'common']);
  const { close } = useModalContext();
  const nameId = useId();
  const navigate = useWorkspaceAwareNavigate();
  const agentId = useAgentStore(builtinAgentSelectors.inboxAgentId);
  const createProject = useProjectStore((s) => s.createProject);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);
  const submit = async () => {
    if (!name.trim() || !agentId || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(undefined);
    try {
      const project = await createProject({ name: name.trim(), coordinatorAgentId: agentId });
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
        <ModalSection heading={t('create.nameLabel')} labelFor={nameId}>
          <Input
            autoFocus
            disabled={pending}
            id={nameId}
            maxLength={255}
            placeholder={t('create.namePlaceholder')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onPressEnter={() => void submit()}
          />
          {error !== undefined && <AsyncError error={error} onRetry={() => void submit()} />}
        </ModalSection>
      </ModalBody>
      <ModalFooter>
        <Button disabled={pending} onClick={close}>
          {t('cancel', { ns: 'common' })}
        </Button>
        <Button
          disabled={!name.trim() || !agentId}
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

export const openCreateLegalProjectModal = () =>
  createModal({
    content: <CreateLegalProjectContent />,
    footer: null,
    title: translate('create.title', { ns: 'project' }),
    width: 420,
  });
