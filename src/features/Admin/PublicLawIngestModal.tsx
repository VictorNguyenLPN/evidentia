import type { FilesConfigItem } from '@lobechat/types';
import {
  Button,
  createModal,
  Flexbox,
  Input,
  InputPassword,
  ModalFooter,
  Select,
  Text,
  useModalContext,
} from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { t as translate } from 'i18next';
import { PlusIcon } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ProviderIcon } from '@/components/LobeIcons';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER } from '@/const/admin';
import { adminActions } from '@/store/admin/action';
import { densityTokens } from '@/styles/density.stylex';
import type {
  AdminPublicLawIngestConfig,
  AdminPublicLawProviderCredentials,
} from '@/types/adminDatabase';

const styles = stylex.create({
  credentials: {
    alignItems: 'center',
    display: 'grid',
    gap: densityTokens['--lobe-density-content-gap'],
    gridTemplateColumns: 'minmax(0, 1fr) auto',
  },
});

interface PublicLawIngestFormProps {
  initial?: FilesConfigItem;
  onStart: (selection: FilesConfigItem, credentials: AdminPublicLawProviderCredentials) => void;
  providers: Extract<AdminPublicLawIngestConfig, { mode: 'manual' }>['providers'];
}

const PublicLawIngestForm = ({ initial, onStart, providers }: PublicLawIngestFormProps) => {
  const { t } = useTranslation(['common', 'modelProvider']);
  const { close } = useModalContext();
  const apiKeyInputId = useId();
  const [provider, setProvider] = useState(initial?.provider ?? '');
  const [apiKey, setApiKey] = useState('');
  const [baseURL, setBaseURL] = useState('');
  const [model, setModel] = useState('');
  const [models, setModels] = useState<string[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>();
  const fetching = useRef(false);
  const custom = provider === ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER;
  const canFetch = !!provider && !!apiKey.trim() && (!custom || !!baseURL.trim());
  const credentials = { apiKey: apiKey.trim(), ...(custom && { baseURL: baseURL.trim() }) };
  const customLabel = t('menu.addCustomProvider', { ns: 'modelProvider' });
  const providerOptions = [
    ...providers.map(({ id, name }) => ({ label: name, value: id })),
    ...(custom ? [{ label: customLabel, value: ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER }] : []),
  ];
  const resetModels = () => {
    setModels(undefined);
    setModel('');
    setError(undefined);
  };
  const selectProvider = (nextProvider: string) => {
    if (provider === nextProvider) return;
    setProvider(nextProvider);
    setApiKey('');
    setBaseURL('');
    resetModels();
  };
  const fetchModels = async () => {
    if (fetching.current || !canFetch) return;
    fetching.current = true;
    setLoading(true);
    resetModels();
    try {
      setModels(await adminActions.fetchPublicLawEmbeddingModels({ ...credentials, provider }));
    } catch (cause) {
      setError(cause);
    } finally {
      fetching.current = false;
      setLoading(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('admin.db.embeddingProvider')}>
          <Select
            showSearch
            aria-label={t('admin.db.embeddingProvider')}
            disabled={loading}
            options={providerOptions}
            placeholder={t('admin.db.selectEmbeddingProvider')}
            value={provider || null}
            optionRender={({ label, value }) => (
              <Flexbox horizontal align="center" gap={8}>
                {value !== ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER && (
                  <ProviderIcon provider={value} size={16} />
                )}
                {label}
              </Flexbox>
            )}
            onSelect={selectProvider}
          />
          {!custom && (
            <Flexbox horizontal>
              <Button
                disabled={loading}
                icon={PlusIcon}
                size="small"
                variant="text"
                onClick={() => selectProvider(ADMIN_PUBLIC_LAW_CUSTOM_PROVIDER)}
              >
                {customLabel}
              </Button>
            </Flexbox>
          )}
        </ModalSection>
        {provider && (
          <ModalSection heading={t('admin.db.embeddingModel')}>
            {custom && (
              <label>
                {t('admin.db.customProviderURL')}
                <Input
                  autoFocus
                  disabled={loading}
                  maxLength={2048}
                  placeholder="https://api.example.com/v1"
                  value={baseURL}
                  onChange={(event) => {
                    setBaseURL(event.target.value);
                    resetModels();
                  }}
                />
              </label>
            )}
            <label htmlFor={apiKeyInputId}>
              {t('providerModels.config.apiKey.title', { ns: 'modelProvider' })}
            </label>
            <div {...stylex.props(styles.credentials)}>
              <InputPassword
                autoComplete="new-password"
                disabled={loading}
                id={apiKeyInputId}
                maxLength={8192}
                value={apiKey}
                onChange={(event) => {
                  setApiKey(event.target.value);
                  resetModels();
                }}
              />
              <Button disabled={!canFetch} loading={loading} onClick={() => void fetchModels()}>
                {t('admin.db.fetchEmbeddingModels')}
              </Button>
            </div>
            <Text type="secondary">{t('admin.db.ingestModelHelp')}</Text>
            {!!error && (
              <AsyncError
                align="start"
                error={error}
                title={t('admin.db.fetchModelsFailed')}
                variant="inline"
                onRetry={() => void fetchModels()}
              />
            )}
            {models &&
              (models.length ? (
                <Select
                  showSearch
                  aria-label={t('admin.db.embeddingModel')}
                  options={models.map((id) => ({ label: id, value: id }))}
                  placeholder={t('admin.db.selectFetchedModel')}
                  value={model || null}
                  onSelect={setModel}
                />
              ) : (
                <Text type="secondary">{t('admin.db.noFetchedModels')}</Text>
              ))}
          </ModalSection>
        )}
      </ModalBody>
      <ModalFooter>
        <Button onClick={close}>{t('cancel')}</Button>
        <Button
          disabled={!canFetch || !model || loading}
          variant="primary"
          onClick={() => {
            close();
            onStart({ model, provider }, credentials);
          }}
        >
          {t('admin.db.startIngest')}
        </Button>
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
