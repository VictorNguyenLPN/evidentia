import type { PersonalChatSelection } from '@/const/personalChatApi';
import type { PersonalChatApiSettings } from '@/services/personalChatApi';
import { personalChatApiActions, usePersonalChatApiStore } from '@/store/personalChatApi/store';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

export const usePersonalChatApi = (enabled = true) => {
  const viewerId = useUserStore(userProfileSelectors.userId);
  const userId = enabled && viewerId ? viewerId : null;
  const sync = personalChatApiActions.useSettings(userId);
  const data = usePersonalChatApiStore(({ settings }) => (userId ? settings[userId] : undefined));
  return { ...sync, data };
};

export const getPersonalModelSelection = (
  connections: PersonalChatApiSettings['connections'],
  draft?: Partial<PersonalChatSelection> | null,
) => {
  const { model, provider } = draft ?? {};
  return model &&
    provider &&
    connections.some(
      (connection) =>
        connection.provider === provider &&
        getSelectablePersonalModels(connection).some(({ id }) => id === model),
    )
    ? { model, provider }
    : undefined;
};

export const getSelectablePersonalModels = (
  connection: PersonalChatApiSettings['connections'][number],
) => {
  if (connection.disabled || !connection.hasApiKey) return [];
  const disabled = new Set(
    connection.modelOverrides?.filter(({ enabled }) => !enabled).map(({ id }) => id),
  );
  return connection.models.filter(({ id }) => !disabled.has(id));
};
