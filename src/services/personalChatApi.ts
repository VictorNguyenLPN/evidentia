import { lambdaClient } from '@/libs/trpc/client';

const quiet = { context: { showNotification: false } };

export const personalChatApiService = {
  addModel: (input: Parameters<typeof lambdaClient.personalChatApi.addModel.mutate>[0]) =>
    lambdaClient.personalChatApi.addModel.mutate(input, quiet),
  checkModel: (input: Parameters<typeof lambdaClient.personalChatApi.checkModel.mutate>[0]) =>
    lambdaClient.personalChatApi.checkModel.mutate(input, quiet),
  clearFetchedModels: (
    input: Parameters<typeof lambdaClient.personalChatApi.clearFetchedModels.mutate>[0],
  ) => lambdaClient.personalChatApi.clearFetchedModels.mutate(input, quiet),
  connect: (input: Parameters<typeof lambdaClient.personalChatApi.connect.mutate>[0]) =>
    lambdaClient.personalChatApi.connect.mutate(input, quiet),
  disconnect: (input: Parameters<typeof lambdaClient.personalChatApi.disconnect.mutate>[0]) =>
    lambdaClient.personalChatApi.disconnect.mutate(input, quiet),
  getSettings: () => lambdaClient.personalChatApi.getSettings.query(undefined, quiet),
  refreshConnection: (
    input: Parameters<typeof lambdaClient.personalChatApi.refreshConnection.mutate>[0],
  ) => lambdaClient.personalChatApi.refreshConnection.mutate(input, quiet),
  removeCustomModel: (
    input: Parameters<typeof lambdaClient.personalChatApi.removeCustomModel.mutate>[0],
  ) => lambdaClient.personalChatApi.removeCustomModel.mutate(input, quiet),
  updateCustomModel: (
    input: Parameters<typeof lambdaClient.personalChatApi.updateCustomModel.mutate>[0],
  ) => lambdaClient.personalChatApi.updateCustomModel.mutate(input, quiet),
  resetModels: (input: Parameters<typeof lambdaClient.personalChatApi.resetModels.mutate>[0]) =>
    lambdaClient.personalChatApi.resetModels.mutate(input, quiet),
  resolveChat: (signal?: AbortSignal) =>
    lambdaClient.personalChatApi.resolveChat.query(undefined, { ...quiet, signal }),
  saveApiKey: (input: Parameters<typeof lambdaClient.personalChatApi.saveApiKey.mutate>[0]) =>
    lambdaClient.personalChatApi.saveApiKey.mutate(input, quiet),
  setConnectionEnabled: (
    input: Parameters<typeof lambdaClient.personalChatApi.setConnectionEnabled.mutate>[0],
  ) => lambdaClient.personalChatApi.setConnectionEnabled.mutate(input, quiet),
  setModelsEnabled: (
    input: Parameters<typeof lambdaClient.personalChatApi.setModelsEnabled.mutate>[0],
  ) => lambdaClient.personalChatApi.setModelsEnabled.mutate(input, quiet),
  setResponseApiEnabled: (
    input: Parameters<typeof lambdaClient.personalChatApi.setResponseApiEnabled.mutate>[0],
  ) => lambdaClient.personalChatApi.setResponseApiEnabled.mutate(input, quiet),
  setRoleModel: (input: Parameters<typeof lambdaClient.personalChatApi.setRoleModel.mutate>[0]) =>
    lambdaClient.personalChatApi.setRoleModel.mutate(input, quiet),
  setSelection: (input: Parameters<typeof lambdaClient.personalChatApi.setSelection.mutate>[0]) =>
    lambdaClient.personalChatApi.setSelection.mutate(input, quiet),
  setSource: (input: Parameters<typeof lambdaClient.personalChatApi.setSource.mutate>[0]) =>
    lambdaClient.personalChatApi.setSource.mutate(input, quiet),
};

export type PersonalChatApiSettings = Awaited<
  ReturnType<typeof personalChatApiService.getSettings>
>;
