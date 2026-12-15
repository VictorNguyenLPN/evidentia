import { Flexbox, Segmented } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import type { ChatApiSource, PersonalChatSelection } from '@/const/personalChatApi';
import { PersonalModelPicker } from '@/features/PersonalChatApi/PersonalModelPicker';
import { openPersonalProviderModal } from '@/features/PersonalChatApi/ProviderModal';
import {
  getPersonalModelSelection,
  getSelectablePersonalModels,
  usePersonalChatApi,
} from '@/features/PersonalChatApi/usePersonalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

import { LobeMessage } from '../components/LobeMessage';
import { StepNavigation } from '../components/StepNavigation';

interface ChatApiSourceStepProps {
  onBack: () => void;
  onNext: () => void;
  setSource: (source: ChatApiSource) => void;
  source: ChatApiSource;
}

export const ChatApiSourceStep = ({
  onBack,
  onNext,
  setSource,
  source,
}: ChatApiSourceStepProps) => {
  const { t } = useTranslation('setting');
  const { data, error, revalidate } = usePersonalChatApi();
  const hasConnection = data?.connections.some(
    (connection) => getSelectablePersonalModels(connection).length > 0,
  );

  return (
    <Flexbox gap={16}>
      <LobeMessage disableTypewriter sentences={[t('personalChatApi.scope')]} />
      <Segmented<ChatApiSource>
        block
        label={t('personalChatApi.source')}
        value={source}
        options={[
          { label: t('personalChatApi.system'), value: 'system' },
          { label: t('personalChatApi.personal'), value: 'personal' },
        ]}
        onChange={(value) => {
          setSource(value);
          if (value === 'personal' && !hasConnection)
            openPersonalProviderModal({
              onboarding: true,
              provider: data?.connections.find(({ hasApiKey }) => hasApiKey)?.provider,
            });
        }}
      />
      {source === 'personal' && !!error && <AsyncError error={error} onRetry={revalidate} />}
      <StepNavigation
        nextDisabled={source === 'personal' && !hasConnection}
        onBack={onBack}
        onNext={onNext}
      />
    </Flexbox>
  );
};

export const PersonalChatModelStep = ({
  onBack,
  onComplete,
}: {
  onBack: () => void;
  onComplete: () => Promise<void>;
}) => {
  const { data, error } = usePersonalChatApi();
  const [draft, setDraft] = useState<Partial<PersonalChatSelection>>();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const connections =
    data?.connections.filter((connection) => getSelectablePersonalModels(connection).length > 0) ??
    [];
  const [onlyProvider] = connections.length === 1 ? connections : [];
  const selection =
    draft ??
    (onlyProvider
      ? {
          model:
            data?.selection?.provider === onlyProvider.provider ? data.selection.model : undefined,
          provider: onlyProvider.provider,
        }
      : data?.selection);
  const valid = getPersonalModelSelection(connections, selection);
  const finish = async () => {
    if (!valid || saving) return;
    setSaving(true);
    setFailure(undefined);
    try {
      await personalChatApiActions.setSource({ selection: valid, source: 'personal' });
      await onComplete();
    } catch (cause) {
      setFailure(cause);
      setSaving(false);
    }
  };

  return (
    <Flexbox gap={16}>
      <PersonalModelPicker
        connections={connections}
        disabled={saving}
        showProvider={!onlyProvider}
        value={selection}
        onChange={setDraft}
      />
      {!!(failure ?? error) && <AsyncError error={failure ?? error} />}
      <StepNavigation
        nextDisabled={!valid}
        saving={saving}
        onBack={onBack}
        onNext={() => void finish()}
      />
    </Flexbox>
  );
};
