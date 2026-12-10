import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ModelSelect } from './index';

const { guardState, selectState, storeState } = vi.hoisted(() => ({
  guardState: {} as { isModelHidden?: (modelId: string, providerId: string) => boolean },
  selectState: { options: undefined as unknown },
  storeState: {
    builtinAiModelList: [],
    enabledAiProviders: [],
    enabledChatModelList: [
      {
        children: [
          { abilities: {}, displayName: 'Mini', id: 'mini' },
          { abilities: {}, displayName: 'Opus', id: 'opus' },
        ],
        id: 'anthropic',
        name: 'Anthropic',
      },
      {
        children: [{ abilities: {}, displayName: 'Opus', id: 'opus' }],
        id: 'openai',
        name: 'OpenAI',
      },
      {
        children: [{ abilities: {}, displayName: 'DeepSeek', id: 'deepseek-chat' }],
        id: 'deepseek',
        name: 'DeepSeek',
      },
      {
        children: [{ abilities: {}, displayName: 'Local Model', id: 'local-model' }],
        id: 'my-endpoint',
        name: 'My Endpoint',
        source: 'custom',
      },
    ],
    isInitAiProviderRuntimeState: true,
    modelRedirects: {},
    toggleProviderEnabled: vi.fn(),
    toggleProviderModelEnabled: vi.fn(),
  },
}));

vi.mock('@lobehub/ui', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  Select: ({ options }: { options?: unknown }) => {
    selectState.options = options;
    return null;
  },
}));

vi.mock('@/business/client/hooks/useBusinessModelListGuard', () => ({
  useBusinessModelListGuard: () => guardState,
}));

vi.mock('@/components/ModelSelect', () => ({
  ModelItemRender: () => null,
  ProviderItemRender: () => null,
  TAG_CLASSNAME: 'tag',
}));

vi.mock('@/store/aiInfra', () => ({
  aiProviderSelectors: {},
  useAiInfraStore: (selector: (s: typeof storeState) => unknown) => selector(storeState),
}));

type Group = { options: { value: string }[] };

const optionValues = () =>
  (selectState.options as Group[]).flatMap((group) => group.options.map((option) => option.value));

describe('ModelSelect business-hidden models', () => {
  beforeEach(() => {
    guardState.isModelHidden = undefined;
    selectState.options = undefined;
  });

  it('offers chat models from supported builtin and custom providers', () => {
    renderToStaticMarkup(<ModelSelect />);

    expect(optionValues()).toEqual([
      'anthropic/mini',
      'anthropic/opus',
      'openai/opus',
      'my-endpoint/local-model',
    ]);
  });

  it('leaves out the models the business guard hides', () => {
    guardState.isModelHidden = (modelId, providerId) =>
      providerId === 'anthropic' && modelId === 'opus';

    renderToStaticMarkup(<ModelSelect />);

    expect(optionValues()).toEqual(['anthropic/mini', 'openai/opus', 'my-endpoint/local-model']);
  });
});
