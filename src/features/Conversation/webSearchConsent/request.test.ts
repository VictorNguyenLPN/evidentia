import { beforeEach, describe, expect, it, vi } from 'vitest';

import { requestWebSearchConsent, usePendingWebSearchConsent } from './request';

const mocks = vi.hoisted(() => ({
  assess: vi.fn(),
  resolve: vi.fn(),
  searchMode: 'off',
}));
vi.mock('@/libs/trpc/client', () => ({
  lambdaClient: {
    aiAgent: {
      assessWebSearch: { mutate: mocks.assess },
      resolveWebSearch: { mutate: mocks.resolve },
    },
  },
}));
vi.mock('@/store/agent', () => ({ getAgentStoreState: () => ({}) }));
vi.mock('@/store/agent/selectors', () => ({
  builtinAgentSelectors: { inboxAgentId: () => 'inbox' },
  chatConfigByIdSelectors: { getSearchModeById: () => () => mocks.searchMode },
}));

const assessment = {
  query: 'Verify the latest Python release',
  remembered: false,
  ticket: 'ticket',
};
const messageId = 'user-message';
const request = (signal: AbortSignal, agentId = 'inbox') =>
  requestWebSearchConsent({
    agentId,
    messageId,
    question: assessment.query,
    scope: 'topic:chat',
    signal,
  });
const pending = () => usePendingWebSearchConsent.getState().requests[messageId];

describe('inline web search approval', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.searchMode = 'off';
    usePendingWebSearchConsent.setState({ requests: {} });
    mocks.assess.mockResolvedValue(assessment);
    mocks.resolve.mockResolvedValue('receipt');
  });

  it('pauses the user turn until a choice and submits it once', async () => {
    const { signal } = new AbortController();
    const receipt = request(signal);
    await vi.waitFor(() => expect(pending()?.query).toBe(assessment.query));
    expect(mocks.resolve).not.toHaveBeenCalled();

    pending()?.choose('once');
    expect(pending()?.submitting).toBe(true);
    pending()?.choose('chat');
    await expect(receipt).resolves.toBe('receipt');
    expect(mocks.resolve).toHaveBeenCalledExactlyOnceWith(
      { choice: 'once', ticket: 'ticket' },
      { signal },
    );
    expect(pending()).toBeUndefined();
  });

  it('dismisses the card without authorizing search when the send is cancelled', async () => {
    const controller = new AbortController();
    const receipt = request(controller.signal);
    await vi.waitFor(() => expect(pending()).toBeDefined());
    controller.abort();
    await expect(receipt).resolves.toBeUndefined();
    expect(pending()).toBeUndefined();
    expect(mocks.resolve).not.toHaveBeenCalled();
  });

  it('passes a saved permission to the server without opening a new card', async () => {
    const { signal } = new AbortController();
    mocks.assess.mockResolvedValue({ ...assessment, remembered: true });
    await expect(request(signal)).resolves.toBe('receipt');
    expect(mocks.resolve).toHaveBeenCalledExactlyOnceWith(
      { choice: 'remembered', ticket: 'ticket' },
      { signal },
    );
    expect(pending()).toBeUndefined();
  });

  it('leaves enabled search and other agents on their existing send paths', async () => {
    const { signal } = new AbortController();
    await expect(request(signal, 'other-agent')).resolves.toBeUndefined();
    mocks.searchMode = 'auto';
    await expect(request(signal)).resolves.toBeUndefined();
    expect(mocks.assess).not.toHaveBeenCalled();
  });
});
