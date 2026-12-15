import { Flexbox, Select, Text, toast } from '@lobehub/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import {
  PERSONAL_CHAT_PROVIDERS,
  PERSONAL_PROVIDERS_PATH,
  type PersonalChatSelection,
} from '@/const/personalChatApi';
import { getPersonalBuiltinCatalog } from '@/const/personalModelCatalog';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

import { getSelectablePersonalModels } from './usePersonalChatApi';

const optionValue = ({ model, provider }: PersonalChatSelection) => `${provider}:${model}`;

export const PersonalChatModelControl = ({ settings }: { settings: PersonalChatApiSettings }) => {
  const { t } = useTranslation('setting');
  const [saving, setSaving] = useState(false);
  const choices = settings.connections.flatMap((connection) =>
    getSelectablePersonalModels(connection).map(({ id, name }) => ({
      label: `${PERSONAL_CHAT_PROVIDERS[connection.provider]} · ${name}`,
      selection: { model: id, provider: connection.provider },
      value: optionValue({ model: id, provider: connection.provider }),
    })),
  );
  const current = settings.selection && optionValue(settings.selection);
  if (settings.selection && !choices.some(({ value }) => value === current)) {
    const { provider, model } = settings.selection;
    const connection = settings.connections.find((item) => item.provider === provider);
    const card = getPersonalBuiltinCatalog(provider).find(
      ({ id, type }) => id === model && type === 'chat',
    );
    if (
      card &&
      connection?.hasApiKey &&
      !connection.disabled &&
      !connection.modelOverrides?.some(({ id, enabled }) => id === model && !enabled)
    ) {
      choices.unshift({
        label: `${PERSONAL_CHAT_PROVIDERS[provider]} · ${card.displayName ?? card.id}`,
        selection: settings.selection,
        value: optionValue(settings.selection),
      });
    }
  }
  const select = async (value: string) => {
    const choice = choices.find((option) => option.value === value);
    if (!choice || value === current) return;
    setSaving(true);
    try {
      await personalChatApiActions.setSelection(choice.selection);
    } catch {
      toast.error(t('personalChatApi.modelSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Flexbox horizontal align="center" gap={6}>
      <Text fontSize={12} type="secondary">
        {t('personalChatApi.personal')}
      </Text>
      {choices.length ? (
        <Select
          showSearch
          disabled={saving}
          label={t('personalChatApi.model')}
          options={choices}
          placeholder={t('personalChatApi.model')}
          size="small"
          style={{ maxWidth: 230 }}
          value={choices.find(({ value }) => value === current)?.value}
          onChange={(value) => void select(String(value))}
        />
      ) : (
        <Link to={`${PERSONAL_PROVIDERS_PATH}/all`}>{t('personalChatApi.manageProviders')}</Link>
      )}
    </Flexbox>
  );
};
