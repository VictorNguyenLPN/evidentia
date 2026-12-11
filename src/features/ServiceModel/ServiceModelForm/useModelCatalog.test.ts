import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useModelOptions } from './useModelCatalog';

const { guard, state } = vi.hoisted(() => ({
  guard: { current: {} as { isModelHidden?: (model: string, provider: string) => boolean } },
  state: {
    aiProviderRuntimeConfig: {},
    enabledAiModels: [],
    enabledAiProviders: [],
    enabledChatModelList: [
      {
        children: [
          { abilities: { vision: true }, displayName: 'Mini', id: 'mini' },
          { abilities: { vision: true }, displayName: 'Opus', id: 'opus' },
        ],
        id: 'anthropic',
        name: 'Anthropic',
      },
      { children: [{ abilities: {}, id: 'gpt' }], id: 'openai', name: 'OpenAI' },
      { children: [{ abilities: {}, id: 'deepseek-chat' }], id: 'deepseek', name: 'DeepSeek' },
      {
        children: [{ abilities: { vision: true }, id: 'local-model' }],
        id: 'my-endpoint',
        name: 'My Endpoint',
        source: 'custom',
      },
    ],
  },
}));

vi.mock('@/store/aiInfra', () => ({
  aiProviderSelectors: { enabledAsrModelList: () => [], enabledEmbeddingModelList: () => [] },
  useAiInfraStore: (selector: (s: typeof state) => unknown) => selector(state),
}));
vi.mock('@/business/client/hooks/useBusinessModelListGuard', () => ({
  useBusinessModelListGuard: () => guard.current,
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('./ModelLabel', () => ({ ModelLabel: () => null }));

const values = (kind: 'chat' | 'vision') => {
  const { result } = renderHook(() => useModelOptions(kind));
  return (result.current.groups as { options: { value: string }[] }[]).flatMap((group) =>
    group.options.map((option) => option.value),
  );
};

describe('useModelOptions', () => {
  beforeEach(() => {
    guard.current = {};
  });

  it('offers enabled chat models from supported builtin and custom providers', () => {
    expect(values('chat')).toEqual([
      'anthropic/mini',
      'anthropic/opus',
      'openai/gpt',
      'my-endpoint/local-model',
    ]);
  });

  it('leaves out chat and vision models the business policy hides', () => {
    guard.current = {
      isModelHidden: (model, provider) => provider === 'anthropic' && model === 'opus',
    };

    expect(values('chat')).toEqual(['anthropic/mini', 'openai/gpt', 'my-endpoint/local-model']);
    expect(values('vision')).toEqual(['anthropic/mini', 'my-endpoint/local-model']);
  });
});
