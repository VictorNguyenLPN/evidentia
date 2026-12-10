import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import type { ServiceModelRef, ServiceModelRole } from '@lobechat/types';
import { Button, Flexbox, Select, Text } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { toOptionValue, useModelName, useModelOptions } from './ServiceModelForm/useModelCatalog';

interface RoleModelPickerProps {
  disabled?: boolean;
  onChange: (choice: ServiceModelRef | null) => void;
  onPendingChange?: (pending: boolean) => void;
  role: ServiceModelRole;
  showRecommendation?: boolean;
  value: ServiceModelRef;
}

export const RoleModelPicker = ({
  disabled,
  onChange,
  onPendingChange,
  role,
  showRecommendation = true,
  value,
}: RoleModelPickerProps) => {
  const { t } = useTranslation('setting');
  const { groups, parseValue } = useModelOptions(
    role === 'embedding' ? 'embedding' : role === 'auditor' ? 'vision' : 'chat',
  );
  const getModelName = useModelName();
  const [draftProvider, setDraftProvider] = useState<string>();
  const recommended = RECOMMENDED_SERVICE_MODELS[role];
  const provider = draftProvider ?? value.provider;
  const providers = new Map([
    ['openrouter', 'OpenRouter'],
    ...groups.map(({ providerId, providerName }) => [providerId, providerName] as const),
  ]);
  if (!providers.has(value.provider)) providers.set(value.provider, value.provider);

  const models = [...(groups.find(({ providerId }) => providerId === provider)?.options ?? [])];
  const addModel = (ref: ServiceModelRef) => {
    const value = toOptionValue(ref);
    const title = getModelName(ref);
    if (!models.some((model) => model.value === value)) {
      models.unshift({ label: <>{title}</>, title, value });
    }
  };
  if (provider === recommended.provider) addModel(recommended);
  if (provider === value.provider) addModel(value);

  const title = t(`serviceModel.role.${role}.title`);
  return (
    <Flexbox gap={8} width="100%">
      <Flexbox horizontal gap={8} style={{ flexWrap: 'wrap' }}>
        <Select
          aria-label={`${title} · ${t('serviceModel.provider')}`}
          disabled={disabled}
          options={[...providers].map(([value, label]) => ({ label, value }))}
          style={{ flex: '1 1 150px', minWidth: 0 }}
          value={provider}
          onChange={(next) => {
            if (typeof next !== 'string') return;
            setDraftProvider(next);
            onPendingChange?.(next !== value.provider);
          }}
        />
        <Select
          aria-label={`${title} · ${t('serviceModel.tierPicker')}`}
          disabled={disabled || models.length === 0}
          options={models}
          placeholder={t('serviceModel.tierPicker')}
          style={{ flex: '2 1 210px', minWidth: 0 }}
          value={provider === value.provider ? toOptionValue(value) : undefined}
          onChange={(next) => {
            if (typeof next !== 'string') return;
            onPendingChange?.(false);
            onChange(parseValue(next));
          }}
        />
      </Flexbox>
      {showRecommendation && (
        <Flexbox horizontal align="center" gap={8} style={{ flexWrap: 'wrap' }}>
          <Button
            disabled={disabled}
            size="small"
            variant="text"
            onClick={() => {
              setDraftProvider(undefined);
              onPendingChange?.(false);
              onChange(null);
            }}
          >
            {t('serviceModel.systemRecommended')}
          </Button>
          <Text fontSize={12} type="secondary">
            {getModelName(recommended)}
          </Text>
        </Flexbox>
      )}
    </Flexbox>
  );
};
