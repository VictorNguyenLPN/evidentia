import { RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import type { ServiceModelRef, ServiceModelRole } from '@lobechat/types';
import { Flexbox, Select } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { ModelLabel } from './ServiceModelForm/ModelLabel';
import { useModelOptions } from './ServiceModelForm/useModelCatalog';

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
  recommendation?: ServiceModelRef;
  role: ServiceModelRole;
  showRecommendation?: boolean;
  value: ServiceModelRef;
}

export const RoleModelPicker = ({
  disabled,
  followsRecommendation,
  onChange,
  recommendation,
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
  const models = groups.flatMap(({ options }) => options);
  const recommended = recommendation ?? RECOMMENDED_SERVICE_MODELS[role];
  const effectiveRecommendation =
    models.find((option) => parseValue(option.value).model === recommended.model) ??
    models.find(
      (option) => parseValue(option.value).model === RECOMMENDED_SERVICE_MODELS[role].model,
    ) ??
    models[0];
  const current = models.find((option) => parseValue(option.value).model === value.model);
  const options =
    showRecommendation && effectiveRecommendation
      ? [
          {
            ...effectiveRecommendation,
            label: (
              <ModelLabel
                hint={t('serviceModel.systemRecommended')}
                model={parseValue(effectiveRecommendation.value).model}
                name={effectiveRecommendation.title}
              />
            ),
            title: `${effectiveRecommendation.title} ${t('serviceModel.systemRecommended')}`,
            value: SYSTEM_RECOMMENDATION_VALUE,
          },
          ...models,
        ]
      : models;

  return (
    <Flexbox width="100%">
      <label htmlFor={id} {...stylex.props(styles.label)}>
        {t(`serviceModel.role.${role}.title`)}
      </label>
      <Select
        showSearch
        disabled={disabled || !options.length}
        id={id}
        options={options}
        placeholder={t(options.length ? 'serviceModel.tierPicker' : 'serviceModel.noEnabledModels')}
        style={{ minHeight: mobile ? 48 : undefined, minWidth: 0 }}
        filterOption={(input, option) => {
          const query = input.trim().toLowerCase();
          return `${option.title ?? ''} ${option.value}`.toLowerCase().includes(query);
        }}
        value={
          showRecommendation && effectiveRecommendation && (followsRecommendation || !current)
            ? SYSTEM_RECOMMENDATION_VALUE
            : current?.value
        }
        onChange={(next) => {
          if (typeof next === 'string') {
            onChange(next === SYSTEM_RECOMMENDATION_VALUE ? null : parseValue(next));
          }
        }}
      />
    </Flexbox>
  );
};
