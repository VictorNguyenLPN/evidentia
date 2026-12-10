import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSelectableChatModels } from './useSelectableChatModels';

const { guard, enabledList } = vi.hoisted(() => ({
  enabledList: [
    {
      children: [{ id: 'mini' }, { id: 'opus' }],
      id: 'anthropic',
    },
    { children: [{ id: 'opus' }], id: 'openai' },
    { children: [{ id: 'deepseek-chat' }], id: 'deepseek' },
    { children: [{ id: 'local-model' }], id: 'my-endpoint', source: 'custom' },
  ],
  guard: { current: {} as { isModelHidden?: (model: string, provider: string) => boolean } },
}));

vi.mock('./useEnabledChatModels', () => ({ useEnabledChatModels: () => enabledList }));
vi.mock('@/business/client/hooks/useBusinessModelListGuard', () => ({
  useBusinessModelListGuard: () => guard.current,
}));

describe('useSelectableChatModels', () => {
  beforeEach(() => {
    guard.current = {};
  });

  it('offers supported builtin and custom providers while omitting legacy builtin providers', () => {
    const { result } = renderHook(() => useSelectableChatModels());
    expect(result.current.map((provider) => provider.id)).toEqual([
      'anthropic',
      'openai',
      'my-endpoint',
    ]);
  });

  it('leaves out the models the business policy hides, per provider', () => {
    guard.current = {
      isModelHidden: (model, provider) => provider === 'anthropic' && model === 'opus',
    };
    const { result } = renderHook(() => useSelectableChatModels());

    expect(result.current.map((p) => [p.id, p.children.map((m) => m.id)])).toEqual([
      ['anthropic', ['mini']],
      ['openai', ['opus']],
      ['my-endpoint', ['local-model']],
    ]);
  });
});
