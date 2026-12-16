import { MANAGED_PROVIDER_ID } from '@lobechat/const';
import type { ServiceModelRef } from '@lobechat/types';
import { Flexbox, Select } from '@lobehub/ui';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { ModelLabel } from './ServiceModelForm/ModelLabel';

interface ModelOption extends ServiceModelRef {
  name: string;
  providerName: string;
}

interface ServiceModelPairPickerProps {
  automatic?: { label: ReactNode; selection?: ServiceModelRef };
  disabled?: boolean;
  onChange: (choice: ServiceModelRef | null) => void;
  options: ModelOption[];
  value?: ServiceModelRef | null;
}

const AUTOMATIC = 0;

export const ServiceModelPairPicker = ({
  automatic,
  disabled,
  onChange,
  options,
  value,
}: ServiceModelPairPickerProps) => {
  const { t } = useTranslation('setting');
  const mobile = useIsMobileWeb();
  const [draftModel, setDraftModel] = useState<string>();
  const model = draftModel ?? value?.model;
  const providers = options.filter((option) => option.model === model);
  const modelOptions = new Map(options.map(({ model, name }) => [model, name]));
  const provider = draftModel
    ? undefined
    : value?.provider === MANAGED_PROVIDER_ID
      ? providers.length === 1
        ? providers[0].provider
        : undefined
      : value?.provider;
  const defaultProvider = automatic?.selection?.provider;
  const selectedProvider =
    provider ?? (model || defaultProvider === MANAGED_PROVIDER_ID ? undefined : defaultProvider);
  const automaticProviderName = options.find(
    ({ model, provider }) =>
      model === automatic?.selection?.model && provider === automatic?.selection?.provider,
  )?.providerName;
  const unavailableModel = value && !modelOptions.has(value.model);
  const unavailableProvider =
    model && selectedProvider && !providers.some(({ provider }) => provider === selectedProvider);
  const controlStyle = { minHeight: mobile ? 48 : undefined, minWidth: 0 };
  const modelPlaceholder = t(
    options.length ? 'serviceModel.tierPicker' : 'serviceModel.noEnabledModels',
  );

  return (
    <Flexbox gap={8} horizontal={!mobile} width="100%">
      <Flexbox flex={1} style={{ minWidth: 0 }}>
        <Select
          showSearch
          disabled={disabled || (options.length === 0 && !value)}
          label={t('serviceModel.tierPicker')}
          placeholder={modelPlaceholder}
          style={controlStyle}
          value={model ?? (automatic ? AUTOMATIC : null)}
          filterOption={(input, option) =>
            `${option.title ?? ''} ${option.value}`
              .toLowerCase()
              .includes(input.trim().toLowerCase())
          }
          options={[
            ...(automatic ? [{ label: automatic.label, value: AUTOMATIC }] : []),
            ...(unavailableModel
              ? [
                  {
                    disabled: true,
                    label: t('serviceModel.unavailable', { name: value.model }),
                    value: value.model,
                  },
                ]
              : []),
            ...Array.from(modelOptions, ([model, name]) => ({
              label: <ModelLabel model={model} name={name} />,
              title: `${name} ${options
                .filter((option) => option.model === model)
                .map((option) => option.providerName)
                .join(' ')}`,
              value: model,
            })),
          ]}
          onChange={(next) => {
            if (next === AUTOMATIC && automatic) {
              setDraftModel(undefined);
              onChange(null);
            } else if (typeof next === 'string') {
              const matches = options.filter(({ model }) => model === next);
              if (matches.length === 1) {
                setDraftModel(undefined);
                onChange({ model: next, provider: matches[0].provider });
              } else {
                setDraftModel(next);
              }
            }
          }}
        />
      </Flexbox>
      <Flexbox flex={1} style={{ minWidth: 0 }}>
        <Select
          disabled={disabled || !providers.length}
          label={t('serviceModel.provider')}
          placeholder={t('serviceModel.selectProvider')}
          style={controlStyle}
          value={selectedProvider ?? null}
          options={[
            ...(!model && selectedProvider
              ? [{ label: automaticProviderName ?? selectedProvider, value: selectedProvider }]
              : []),
            ...(unavailableProvider
              ? [
                  {
                    disabled: true,
                    label: t('serviceModel.unavailable', { name: selectedProvider }),
                    value: selectedProvider,
                  },
                ]
              : []),
            ...providers.map(({ provider, providerName }) => ({
              label: providerName,
              value: provider,
            })),
          ]}
          onChange={(next) => {
            if (!model || typeof next !== 'string') return;
            setDraftModel(undefined);
            onChange({ model, provider: next });
          }}
        />
      </Flexbox>
    </Flexbox>
  );
};
