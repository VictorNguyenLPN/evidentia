import { Flexbox, Select } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { PERSONAL_CHAT_PROVIDERS, type PersonalChatSelection } from '@/const/personalChatApi';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';

import { getSelectablePersonalModels } from './usePersonalChatApi';

interface PersonalModelPickerProps {
  connections: PersonalChatApiSettings['connections'];
  disabled?: boolean;
  onChange: (value: Partial<PersonalChatSelection>) => void;
  showProvider?: boolean;
  value?: Partial<PersonalChatSelection> | null;
}

export const PersonalModelPicker = ({
  connections,
  disabled,
  onChange,
  showProvider = true,
  value,
}: PersonalModelPickerProps) => {
  const { t } = useTranslation('setting');
  const available = connections.filter(
    (connection) => getSelectablePersonalModels(connection).length > 0,
  );
  const connection = available.find(({ provider }) => provider === value?.provider);
  const models = connection ? getSelectablePersonalModels(connection) : [];

  return (
    <Flexbox gap={12}>
      {showProvider && (
        <Select
          disabled={disabled || !available.length}
          label={t('personalChatApi.chooseProvider')}
          placeholder={t('personalChatApi.chooseProvider')}
          value={connection?.provider}
          options={available.map(({ provider }) => ({
            label: PERSONAL_CHAT_PROVIDERS[provider],
            value: provider,
          }))}
          onChange={(provider) => onChange({ provider })}
        />
      )}
      <Select
        showSearch
        disabled={disabled || !models.length}
        label={t('personalChatApi.model')}
        options={models.map(({ id, name }) => ({ label: name, value: id }))}
        placeholder={t('personalChatApi.model')}
        value={models.some(({ id }) => id === value?.model) ? value?.model : undefined}
        onChange={(model) => onChange({ model, provider: connection?.provider })}
      />
    </Flexbox>
  );
};
