import { RequestTrigger } from '@lobechat/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PERSONAL_CHAT_ROUTE_PREFIX } from '@/const/personalChatApi';
import { personalChatApiService } from '@/services/personalChatApi';

import { resolveClientChatModel } from './clientChatModel';

vi.mock('@/services/personalChatApi', () => ({ personalChatApiService: { resolveChat: vi.fn() } }));

const context = { agentId: 'agent', scope: 'main' } as const;
const model = { model: 'chat-model', provider: `${PERSONAL_CHAT_ROUTE_PREFIX}pinned` };

beforeEach(() => vi.clearAllMocks());

describe('client personal chat model selection', () => {
  it('resolves the current API source when regenerating without a model override', async () => {
    vi.mocked(personalChatApiService.resolveChat).mockResolvedValue(model);
    const signal = new AbortController().signal;
    expect(await resolveClientChatModel({ context }, signal)).toEqual(model);
    expect(personalChatApiService.resolveChat).toHaveBeenCalledWith(signal);
  });

  it('keeps the pinned connection when resuming an existing client run', async () => {
    expect(
      await resolveClientChatModel({ context, initialState: { modelRuntimeConfig: model } }),
    ).toEqual(model);
    expect(personalChatApiService.resolveChat).not.toHaveBeenCalled();
  });

  it('leaves background requests on their existing model source', async () => {
    const request = { context, metadata: { trigger: RequestTrigger.ContextCompression } };
    expect(await resolveClientChatModel(request)).toBeUndefined();
    expect(personalChatApiService.resolveChat).not.toHaveBeenCalled();
  });
});
