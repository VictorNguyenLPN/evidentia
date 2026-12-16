import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { addPublicLawChatContext, resolvePublicLawChatContext } from './chatContext';

const mocks = vi.hoisted(() => ({ decide: vi.fn(), retrieve: vi.fn() }));

vi.mock('@/database/models/agent', () => ({
  AgentModel: class {
    resolveIdBySlug = async () => 'inbox-agent';
  },
}));
vi.mock('@/server/services/systemAgent/serviceModels', () => ({
  resolveConfiguredServiceModel: async () => ({
    model: 'decision-model',
    provider: 'decision-provider',
  }),
}));
vi.mock('@/server/modules/ModelRuntime', () => ({
  initModelRuntimeFromDB: async () => ({ decide: mocks.decide }),
}));
vi.mock('./search', () => ({ retrievePublicLaw: mocks.retrieve }));

const input = {
  agentId: 'inbox-agent',
  db: {} as LobeChatDatabase,
  messages: [{ content: 'Điều 123 quy định gì?', role: 'user' }],
  userId: 'reader',
};

const decision = (searchProbability: number, followUpProbability = 0) => ({
  answers: {
    needsPreviousQuestion: { probability: followUpProbability, type: 'boolean' },
    needsPublicLaw: { probability: searchProbability, type: 'boolean' },
  },
});

describe('public document chat context', () => {
  beforeEach(() => vi.resetAllMocks());

  it('leaves ordinary turns alone when the Decision model skips the public library', async () => {
    mocks.decide.mockResolvedValue(decision(0.05));
    await expect(
      resolvePublicLawChatContext({
        ...input,
        messages: [{ content: 'Chào bạn', role: 'user' }],
      }),
    ).resolves.toEqual({
      search: { status: 'skipped' },
    });

    expect(mocks.decide).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'decision-model' }),
      expect.anything(),
    );
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it('retrieves public excerpts when selected by the model and supplies their document links', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockResolvedValue([
      {
        documentId: 'vb 123',
        excerpt: 'Đoạn văn bản nguồn',
        identity: '123/2025',
        score: 0.72,
        title: 'Văn bản nguồn',
        verificationStatus: 'unverified',
      },
      { documentId: 'unrelated', excerpt: 'Không liên quan', score: 0.1 },
    ]);

    const result = await resolvePublicLawChatContext(input);
    const context = result?.context;

    expect(mocks.retrieve).toHaveBeenCalledExactlyOnceWith(
      input.db,
      'reader',
      'Điều 123 quy định gì?',
      expect.any(AbortSignal),
    );
    expect(context).toContain('[1](/public-documents/vb%20123)');
    expect(context).toContain('Đoạn văn bản nguồn');
    expect(context).toContain('in your own words');
    expect(context).toContain('link to the source for the full text');
    expect(context).toContain('unverified');
    expect(context).not.toContain('Không liên quan');
    expect(result?.search).toEqual({
      sources: [
        {
          documentId: 'vb 123',
          identity: '123/2025',
          title: 'Văn bản nguồn',
          verificationStatus: 'unverified',
        },
      ],
      status: 'found',
    });
    const dialogue = [{ content: 'Existing persona', role: 'system' as const }];
    expect(addPublicLawChatContext(dialogue, context!)[0].content).toContain('Existing persona');
    expect(dialogue[0].content).toBe('Existing persona');
  });

  it('passes recent conversational text to the decision and skips unrelated agents and empty turns', async () => {
    mocks.decide.mockResolvedValue(decision(0.95, 0.9));
    mocks.retrieve.mockResolvedValue([]);
    const messages = [
      { content: 'Bộ luật Hình sự', role: 'user' },
      { content: 'Private tool output', role: 'tool' },
      { content: 'Điều đó áp dụng khi nào?', role: 'user' },
    ];
    await resolvePublicLawChatContext({ ...input, agentId: 'other-agent', messages });
    await resolvePublicLawChatContext({
      ...input,
      messages: [...messages, { content: '', role: 'user' }],
    });
    expect(mocks.decide).not.toHaveBeenCalled();

    await expect(resolvePublicLawChatContext({ ...input, messages })).resolves.toMatchObject({
      search: { status: 'empty' },
    });
    expect(mocks.decide.mock.calls[0][0].state.conversation).toEqual([messages[0], messages[2]]);
    expect(mocks.retrieve).toHaveBeenCalledExactlyOnceWith(
      input.db,
      'reader',
      'Bộ luật Hình sự\nĐiều đó áp dụng khi nào?',
      expect.any(AbortSignal),
    );
  });

  it('continues with an explicit lack of evidence when a chosen lookup fails', async () => {
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockRejectedValue(new Error('Embedding provider offline'));

    await expect(resolvePublicLawChatContext(input)).resolves.toMatchObject({
      context: expect.stringContaining('no usable sources'),
      search: { status: 'failed' },
    });
  });

  it('propagates cancellation instead of proceeding to the chat model', async () => {
    const controller = new AbortController();
    mocks.decide.mockResolvedValue(decision(0.95));
    mocks.retrieve.mockImplementation(async () => {
      controller.abort();
      return [];
    });

    await expect(
      resolvePublicLawChatContext({ ...input, signal: controller.signal }),
    ).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});
