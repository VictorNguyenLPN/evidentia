import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import type { ServiceModelRef, ServiceModelRole } from '@lobechat/types';
import { Flexbox, Select, Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ProviderItemRender } from '@/components/ModelSelect';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import type { AiProviderSourceType } from '@/types/aiProvider';

import { ModelLabel } from './ServiceModelForm/ModelLabel';
import { toOptionValue, useModelName, useModelOptions } from './ServiceModelForm/useModelCatalog';

const SYSTEM_RECOMMENDATION_VALUE = '__system__';

const styles = stylex.create({
  label: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});

interface RoleModelPickerProps {
  disabled?: boolean;
  followsRecommendation?: boolean;
  onChange: (choice: ServiceModelRef | null) => void;
  onPendingChange?: (pending: boolean) => void;
  role: ServiceModelRole;
  showRecommendation?: boolean;
  value: ServiceModelRef;
}

export const RoleModelPicker = ({
  disabled,
  followsRecommendation,
  onChange,
  onPendingChange,
  role,
  showRecommendation = true,
  value,
}: RoleModelPickerProps) => {
  const { t } = useTranslation('setting');
  const mobile = useIsMobileWeb();
  const id = useId();
  const { groups, parseValue } = useModelOptions(
    role === 'auditor' ? 'vision' : role === 'embedding' || role === 'decision' ? role : 'chat',
  );
  const getModelName = useModelName();
  const [draftProvider, setDraftProvider] = useState<string>();
  const recommended = RECOMMENDED_SERVICE_MODELS[role];
  const recommendedValue = toOptionValue(recommended);
  const provider = draftProvider ?? value.provider;
  const selectedValue = provider === value.provider ? toOptionValue(value) : undefined;
  const providers = new Map<string, { logo?: string; name: string; source?: AiProviderSourceType }>(
    [
      [
        recommended.provider,
        { name: recommended.provider === 'openrouter' ? 'OpenRouter' : 'Google' },
      ],
      ...groups.map(
        ({ providerId, providerLogo, providerName, providerSource }) =>
          [providerId, { logo: providerLogo, name: providerName, source: providerSource }] as const,
      ),
    ],
  );
  if (!providers.has(value.provider)) providers.set(value.provider, { name: value.provider });

  const models = [...(groups.find(({ providerId }) => providerId === provider)?.options ?? [])];
  const addModel = (ref: ServiceModelRef) => {
    const value = toOptionValue(ref);
    const title = getModelName(ref);
    if (!models.some((model) => model.value === value)) {
      models.unshift({ label: <ModelLabel model={ref.model} name={title} />, title, value });
    }
  };
  if (provider === recommended.provider) addModel(recommended);
  if (provider === value.provider) addModel(value);

  const options = showRecommendation
    ? models.flatMap((option) => {
        if (option.value !== recommendedValue) return [option];
        const systemOption = {
          ...option,
          label: (
            <ModelLabel
              hint={t('serviceModel.systemRecommended')}
              model={recommended.model}
              name={option.title}
            />
          ),
          value: SYSTEM_RECOMMENDATION_VALUE,
        };
        // Keep a saved pin selectable when it matches the current recommendation.
        return selectedValue === recommendedValue && !followsRecommendation
          ? [systemOption, option]
          : [systemOption];
      })
    : models;
  const selection =
    showRecommendation && followsRecommendation && selectedValue === recommendedValue
      ? SYSTEM_RECOMMENDATION_VALUE
      : selectedValue;

  const title = t(`serviceModel.role.${role}.title`);
  return (
    <Flexbox horizontal gap={8} style={{ flexWrap: 'wrap' }} width="100%">
      <label htmlFor={`${id}-provider`} {...stylex.props(styles.label)}>
        {title} · {t('serviceModel.provider')}
      </label>
      <Select
        disabled={disabled}
        id={`${id}-provider`}
        style={{ flex: '1 1 150px', minHeight: mobile ? 44 : undefined, minWidth: 0 }}
        value={provider}
        options={[...providers].map(([value, { logo, name, source }]) => ({
          label: (
            <ProviderItemRender
              logo={logo}
              name={name}
              provider={value}
              source={source}
              type="avatar"
            />
          ),
          title: name,
          value,
        }))}
        onChange={(next) => {
          if (typeof next !== 'string') return;
          setDraftProvider(next);
          onPendingChange?.(next !== value.provider);
        }}
      />
      <label htmlFor={`${id}-model`} {...stylex.props(styles.label)}>
        {title} · {t('serviceModel.tierPicker')}
      </label>
      <Select
        disabled={disabled || options.length === 0}
        id={`${id}-model`}
        options={options}
        placeholder={t('serviceModel.tierPicker')}
        style={{ flex: '2 1 210px', minHeight: mobile ? 48 : undefined, minWidth: 0 }}
        value={selection}
        onChange={(next) => {
          if (typeof next !== 'string') return;
          onPendingChange?.(false);
          if (next === SYSTEM_RECOMMENDATION_VALUE) {
            setDraftProvider(undefined);
            onChange(null);
          } else {
            onChange(parseValue(next));
          }
        }}
      />
      {provider !== value.provider && (
        <Text as={'div'} role="status" style={{ flexBasis: '100%' }} type={'secondary'}>
          {t(options.length ? 'serviceModel.chooseModelToSave' : 'serviceModel.noProviderModels')}
        </Text>
      )}
    </Flexbox>
  );
};
