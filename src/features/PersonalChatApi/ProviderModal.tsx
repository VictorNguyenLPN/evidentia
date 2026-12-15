import { Button, createModal, Input, ModalFooter, Select, useModalContext } from '@lobehub/ui';
import { t as translate } from 'i18next';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import {
  PERSONAL_CHAT_PROVIDER_IDS,
  PERSONAL_CHAT_PROVIDERS,
  type PersonalChatProvider,
} from '@/const/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

interface ProviderModalOptions {
  onboarding?: boolean;
  provider?: PersonalChatProvider;
}

const ProviderModalBody = ({ onboarding, provider }: ProviderModalOptions) => {
  const { t } = useTranslation('setting');
  const { close } = useModalContext();
  const providerId = useId();
  const keyId = useId();
  const options = provider ? [provider] : PERSONAL_CHAT_PROVIDER_IDS;
  const [selected, setSelected] = useState<PersonalChatProvider | undefined>(provider ?? 'openai');
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  const submit = async () => {
    if (pending.current || !selected || !apiKey.trim()) return;
    pending.current = true;
    setSaving(true);
    setError(undefined);
    try {
      await personalChatApiActions.connect({ apiKey, onboarding, provider: selected });
      close();
    } catch (cause) {
      setError(cause);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('tab.provider')} labelFor={providerId}>
          <Select
            disabled={saving || options.length < 2}
            id={providerId}
            value={selected}
            options={options.map((value) => ({
              label: PERSONAL_CHAT_PROVIDERS[value],
              value,
            }))}
            onChange={setSelected}
          />
        </ModalSection>
        <ModalSection heading={t('personalChatApi.apiKey')} labelFor={keyId}>
          <Input
            autoComplete="off"
            disabled={saving}
            id={keyId}
            maxLength={2048}
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            onPressEnter={() => void submit()}
          />
        </ModalSection>
        {!!error && <AsyncError error={error} />}
      </ModalBody>
      <ModalFooter>
        <Button disabled={saving} onClick={close}>
          {translate('cancel', { ns: 'common' })}
        </Button>
        <Button
          disabled={!selected || !apiKey.trim()}
          loading={saving}
          type="primary"
          onClick={() => void submit()}
        >
          {t('personalChatApi.connect')}
        </Button>
      </ModalFooter>
    </>
  );
};

export const openPersonalProviderModal = (options: ProviderModalOptions) =>
  createModal({
    content: <ProviderModalBody {...options} />,
    footer: null,
    styles: { popup: { height: '100dvh', inset: '0 auto auto 0', width: '100dvw' } },
    title: translate('personalChatApi.provider', { ns: 'setting' }),
    width: 'min(420px, calc(100dvw - 32px))',
  });
