import { MANAGED_PROVIDER_ID, RECOMMENDED_SERVICE_MODELS } from '@lobechat/const';
import type { ServiceModelRef, ServiceModelRole } from '@lobechat/types';
import { Flexbox, Select, Text } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { ModelLabel } from './ServiceModelForm/ModelLabel';
import { useModelOptions } from './ServiceModelForm/useModelCatalog';

interface RoleModelPickerProps {
  disabled?: boolean;
  followsRecommendation?: boolean;
  onChange: (choice: ServiceModelRef | null) => void;
  recommendation?: ServiceModelRef;
  role: ServiceModelRole;
  showRecommendation?: boolean;
  value: ServiceModelRef;
}

const AUTOMATIC = 0;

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
  const { groups, parseValue } = useModelOptions(
    role === 'auditor' ? 'vision' : role === 'embedding' || role === 'decision' ? role : 'chat',
  );
  const models = new Map(
    groups.flatMap(({ options }) =>
      options.map(({ title, value }) => {
        const { model } = parseValue(value);
        return [model, title || model] as const;
      }),
    ),
  );
  const recommended = recommendation ?? RECOMMENDED_SERVICE_MODELS[role];
  const name = models.get(recommended.model);
  const systemRecommended = t('serviceModel.systemRecommended');
  const automatic = showRecommendation && followsRecommendation;
  const unavailable = !automatic && !models.has(value.model);

  return (
    <Flexbox gap={8}>
      <Select
        showSearch
        disabled={disabled}
        label={t('serviceModel.tierPicker')}
        value={automatic ? AUTOMATIC : value.model}
        filterOption={(input, option) =>
          `${option.title ?? ''} ${option.value}`.toLowerCase().includes(input.trim().toLowerCase())
        }
        labelRender={(option) =>
          option.value === AUTOMATIC && name ? (
            <ModelLabel hint={systemRecommended} model={recommended.model} name={name} />
          ) : (
            option.label
          )
        }
        options={[
          ...(showRecommendation
            ? [{ label: systemRecommended, title: systemRecommended, value: AUTOMATIC }]
            : []),
          ...(unavailable
            ? [
                {
                  disabled: true,
                  label: t('serviceModel.unavailable', { name: value.model }),
                  value: value.model,
                },
              ]
            : []),
          ...Array.from(models, ([model, name]) => ({
            label: <ModelLabel model={model} name={name} />,
            title: name,
            value: model,
          })),
        ]}
        onChange={(next) => {
          if (next === AUTOMATIC && showRecommendation) onChange(null);
          else if (typeof next === 'string' && models.has(next))
            onChange({ model: next, provider: MANAGED_PROVIDER_ID });
        }}
      />
      {automatic && models.size > 0 && !name && (
        <Text type="secondary">
          {t('serviceModel.recommendationUnavailable', { model: recommended.model })}
        </Text>
      )}
    </Flexbox>
  );
};
