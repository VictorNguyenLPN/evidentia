import { create } from 'zustand';

import type { ReplicaState } from '@/libs/replica';
import {
  createReplicaSlice,
  createReplicaState,
  identityOnlyScope,
  recordLens,
} from '@/libs/replica';
import { personalChatApiService, type PersonalChatApiSettings } from '@/services/personalChatApi';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { personalChatApiResource } from './projection';

interface PersonalChatApiState {
  replica: ReplicaState<PersonalChatApiSettings>;
  settings: Record<string, PersonalChatApiSettings>;
}

export const usePersonalChatApiStore = create<PersonalChatApiState>(() => ({
  replica: createReplicaState(),
  settings: {},
}));

const settingsReplica = createReplicaSlice(personalChatApiResource, {
  fetcher: personalChatApiService.getSettings,
  get: usePersonalChatApiStore.getState,
  set: usePersonalChatApiStore.setState,
  stateKey: 'replica',
  view: recordLens<PersonalChatApiState, PersonalChatApiSettings>('settings'),
});

const refreshAfter = async <T>(write: () => Promise<T>): Promise<T> => {
  const scope = identityOnlyScope.get();
  const userId = userProfileSelectors.userId(useUserStore.getState());
  const result = await write();
  if (userId && scope === identityOnlyScope.get()) await settingsReplica.revalidate(userId);
  return result;
};

export const personalChatApiActions = {
  addModel: (input: Parameters<typeof personalChatApiService.addModel>[0]) =>
    refreshAfter(() => personalChatApiService.addModel(input)),
  checkModel: (input: Parameters<typeof personalChatApiService.checkModel>[0]) =>
    personalChatApiService.checkModel(input),
  clearFetchedModels: (input: Parameters<typeof personalChatApiService.clearFetchedModels>[0]) =>
    refreshAfter(() => personalChatApiService.clearFetchedModels(input)),
  removeCustomModel: (input: Parameters<typeof personalChatApiService.removeCustomModel>[0]) =>
    refreshAfter(() => personalChatApiService.removeCustomModel(input)),
  updateCustomModel: (input: Parameters<typeof personalChatApiService.updateCustomModel>[0]) =>
    refreshAfter(() => personalChatApiService.updateCustomModel(input)),
  resetModels: (input: Parameters<typeof personalChatApiService.resetModels>[0]) =>
    refreshAfter(() => personalChatApiService.resetModels(input)),
  saveApiKey: (input: Parameters<typeof personalChatApiService.saveApiKey>[0]) =>
    refreshAfter(() => personalChatApiService.saveApiKey(input)),
  setModelsEnabled: (input: Parameters<typeof personalChatApiService.setModelsEnabled>[0]) =>
    refreshAfter(() => personalChatApiService.setModelsEnabled(input)),
  connect: (input: Parameters<typeof personalChatApiService.connect>[0]) =>
    refreshAfter(() => personalChatApiService.connect(input)),
  disconnect: (input: Parameters<typeof personalChatApiService.disconnect>[0]) =>
    refreshAfter(() => personalChatApiService.disconnect(input)),
  refreshConnection: (input: Parameters<typeof personalChatApiService.refreshConnection>[0]) =>
    refreshAfter(() => personalChatApiService.refreshConnection(input)),
  setConnectionEnabled: (
    input: Parameters<typeof personalChatApiService.setConnectionEnabled>[0],
  ) => refreshAfter(() => personalChatApiService.setConnectionEnabled(input)),
  setResponseApiEnabled: (
    input: Parameters<typeof personalChatApiService.setResponseApiEnabled>[0],
  ) => refreshAfter(() => personalChatApiService.setResponseApiEnabled(input)),
  setRoleModel: (input: Parameters<typeof personalChatApiService.setRoleModel>[0]) =>
    refreshAfter(() => personalChatApiService.setRoleModel(input)),
  setSelection: (input: Parameters<typeof personalChatApiService.setSelection>[0]) =>
    refreshAfter(() => personalChatApiService.setSelection(input)),
  setSource: (input: Parameters<typeof personalChatApiService.setSource>[0]) =>
    refreshAfter(() => personalChatApiService.setSource(input)),
  useSettings: (userId: string | null) => settingsReplica.useSync(userId),
};
