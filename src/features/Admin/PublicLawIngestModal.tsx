import type { FilesConfigItem } from '@lobechat/types';
import {
  Button,
  createModal,
  Flexbox,
  ModalFooter,
  Select,
  Text,
  useModalContext,
} from '@lobehub/ui';
import { t as translate } from 'i18next';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ProviderIcon } from '@/components/LobeIcons';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import type { AdminPublicLawEmbeddingProvider } from '@/types/adminDatabase';

interface PublicLawIngestFormProps {
  initial?: FilesConfigItem;
  onStart: (selection: FilesConfigItem) => void;
  providers: AdminPublicLawEmbeddingProvider[];
}

const PublicLawIngestForm = ({ initial, onStart, providers }: PublicLawIngestFormProps) => {
  const { t } = useTranslation('common');
  const { close } = useModalContext();
  const providerSelectId = useId();
  const modelSelectId = useId();
  const initialProvider = providers.find(({ id }) => id === initial?.provider) ?? providers[0];
  const [providerId, setProviderId] = useState(initialProvider?.id);
  const [modelId, setModelId] = useState(
    initialProvider?.id === initial?.provider ? initial?.model : undefined,
  );
  const provider = providers.find(({ id }) => id === providerId);
  const model = provider?.models.find(({ id }) => id === modelId);

  return (
    <>
      <ModalBody>
        {provider ? (
          <>
            <ModalSection heading={t('admin.db.embeddingProvider')} labelFor={providerSelectId}>
              <Select
                showSearch
                id={providerSelectId}
                options={providers.map(({ id, name }) => ({ label: name, value: id }))}
                value={provider.id}
                optionRender={({ label, value }) => (
                  <Flexbox horizontal align="center" gap={8}>
                    <ProviderIcon provider={value} size={16} />
                    {label}
                  </Flexbox>
                )}
                onSelect={(id) => {
                  if (id === providerId) return;
                  setProviderId(id);
                  setModelId(undefined);
                }}
              />
            </ModalSection>
            <ModalSection heading={t('admin.db.embeddingModel')} labelFor={modelSelectId}>
              <Select
                showSearch
                id={modelSelectId}
                options={provider.models.map(({ id, name }) => ({ label: name, value: id }))}
                placeholder={t('admin.db.selectEmbeddingModel')}
                value={model?.id ?? null}
                onSelect={setModelId}
              />
            </ModalSection>
          </>
        ) : (
          <Text type="secondary">{t('admin.db.noEnabledEmbeddingModels')}</Text>
        )}
      </ModalBody>
      <ModalFooter>
        <Button onClick={close}>{t('cancel')}</Button>
        {provider && (
          <Button
            disabled={!model}
            variant="primary"
            onClick={() => {
              if (!model) return;
              close();
              onStart({ model: model.id, provider: provider.id });
            }}
          >
            {t('admin.db.startIngest')}
          </Button>
        )}
      </ModalFooter>
    </>
  );
};

export const openPublicLawIngestModal = (props: PublicLawIngestFormProps) =>
  createModal({
    content: <PublicLawIngestForm {...props} />,
    footer: null,
    title: translate('admin.db.ingestModelTitle', { ns: 'common' }),
    width: 460,
  });
