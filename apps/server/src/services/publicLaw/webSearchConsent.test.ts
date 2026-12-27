import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import {
  assessWebSearch,
  readWebSearchReceipt,
  resolveWebSearch,
  revokeWebSearch,
} from './webSearchConsent';

const mocks = vi.hoisted(() => ({
  data: new Map<string, string>(),
  decide: vi.fn(),
  searchMode: 'off',
  webSearch: vi.fn(),
}));

vi.mock('@/database/models/agent', () => ({
  AgentModel: class {
    getAgentConfigById = async () => ({ chatConfig: { searchMode: mocks.searchMode } });
    resolveIdBySlug = async () => 'inbox';
  },
}));
vi.mock('@/server/services/redis/client', () => ({
  getDefaultRedisClient: async () => ({
    del: async (key: string) => Number(mocks.data.delete(key)),
    eval: async (_script: string, _keys: number, key: string) => {
      const value = mocks.data.get(key);
      mocks.data.delete(key);
      return value;
    },
    exists: async (key: string) => Number(mocks.data.has(key)),
    get: async (key: string) => mocks.data.get(key),
    setex: async (key: string, _ttl: number, value: string) => mocks.data.set(key, value),
  }),
}));
vi.mock('@/server/services/systemAgent/serviceModels', () => ({
  resolveConfiguredServiceModel: async () => ({ model: 'decision', provider: 'fixture' }),
}));
vi.mock('@/server/modules/ModelRuntime', () => ({
  initModelRuntimeFromDB: async () => ({ decide: mocks.decide }),
}));
vi.mock('@/server/services/search/userChannels', () => ({
  getUserChannelPreferences: async () => undefined,
}));
vi.mock('@/server/services/search', () => ({
  SearchService: class {
    webSearch = mocks.webSearch;
  },
}));

const db = {} as LobeChatDatabase;
const owner = { userId: 'user', workspaceId: 'workspace' };
const scope = 'topic:abc';
const question = 'What is the latest official Python release?';
const assess = (chatScope = scope) =>
  assessWebSearch(db, owner, { agentId: 'inbox', question, scope: chatScope });

describe('Inbox web search consent', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.data.clear();
    mocks.searchMode = 'off';
    mocks.decide.mockResolvedValue({
      answers: { needsWebSearch: { probability: 0.9, type: 'boolean' } },
    });
    mocks.webSearch.mockResolvedValue({
      results: [
        {
          content: 'Official downloads',
          title: 'Python',
          url: 'https://www.python.org/downloads/',
        },
        { content: 'unsafe link', title: 'Ignored', url: 'javascript:alert(1)' },
      ],
    });
  });

  it('checks attachment passages before requesting permission and only sends the question to search', async () => {
    const selections = [{ content: 'Private notes', id: 'notes', source: 'text' as const }];
    const input = { agentId: 'inbox', question, scope, selections };
    const assessment = (probability: number) => ({
      answers: {
        attachmentSufficient: { probability, type: 'boolean' },
        needsWebSearch: { probability: 1, type: 'boolean' },
      },
    });
    mocks.decide.mockResolvedValueOnce(assessment(1)).mockResolvedValueOnce(assessment(0));
    expect(await assessWebSearch(db, owner, input)).toBeUndefined();
    expect(mocks.decide.mock.calls[0][0].state.attachments[0].excerpt).toBe('Private notes');
    const ticket = await assessWebSearch(db, owner, input);
    expect(ticket?.query).toBe(question);
    expect(mocks.webSearch).not.toHaveBeenCalled();
    await resolveWebSearch(db, owner, ticket!.ticket, 'once');
    expect(mocks.webSearch).toHaveBeenCalledWith({ query: question });
  });

  it('assesses before searching and records a decline without invoking the provider', async () => {
    const assessment = (await assess())!;
    expect(assessment).toMatchObject({ query: question, remembered: false });
    expect(mocks.webSearch).not.toHaveBeenCalled();

    const receipt = await resolveWebSearch(db, owner, assessment.ticket, 'declined');
    expect(mocks.webSearch).not.toHaveBeenCalled();
    expect(await readWebSearchReceipt(owner, scope, receipt, question)).toMatchObject({
      activity: { choice: 'declined', sources: [], status: 'declined' },
    });
  });

  it('searches once per assessment and binds the evidence to the owner, chat and question', async () => {
    const { ticket } = (await assess())!;
    const receipt = await resolveWebSearch(db, owner, ticket, 'once');
    expect(await resolveWebSearch(db, owner, ticket, 'once')).toBeUndefined();
    expect(mocks.webSearch).toHaveBeenCalledExactlyOnceWith({ query: question });
    expect(await readWebSearchReceipt(owner, scope, receipt, question)).toMatchObject({
      activity: {
        choice: 'once',
        sources: [{ url: 'https://www.python.org/downloads/' }],
        status: 'found',
      },
      evidence: [{ excerpt: 'Official downloads' }],
    });
    expect(await readWebSearchReceipt(owner, scope, receipt, 'Different question')).toBeUndefined();
    expect(await readWebSearchReceipt(owner, 'topic:other', receipt, question)).toBeUndefined();
    expect(
      await readWebSearchReceipt({ userId: 'other' }, scope, receipt, question),
    ).toBeUndefined();
    expect((await assess())?.remembered).toBe(false);
  });

  it('remembers only the selected chat and rejects remembered consent after revocation', async () => {
    expect(
      await resolveWebSearch(db, owner, (await assess())!.ticket, 'remembered'),
    ).toBeUndefined();
    expect(mocks.webSearch).not.toHaveBeenCalled();
    await resolveWebSearch(db, owner, (await assess())!.ticket, 'chat');
    const remembered = (await assess())!;
    expect(remembered.remembered).toBe(true);
    expect((await assess('topic:other'))?.remembered).toBe(false);
    await resolveWebSearch(db, owner, remembered.ticket, 'remembered');
    expect(mocks.webSearch).toHaveBeenCalledTimes(2);
    const stale = (await assess())!;
    expect(await revokeWebSearch(owner, scope)).toBe(true);
    expect(await resolveWebSearch(db, owner, stale.ticket, 'remembered')).toBeUndefined();
    expect(mocks.webSearch).toHaveBeenCalledTimes(2);
  });

  it('leaves ordinary questions and the enabled search mode on their existing paths', async () => {
    mocks.decide.mockResolvedValueOnce({
      answers: { needsWebSearch: { probability: 0.1, type: 'boolean' } },
    });
    expect(await assess()).toBeUndefined();
    mocks.searchMode = 'auto';
    expect(await assess()).toBeUndefined();
    expect(mocks.decide).toHaveBeenCalledTimes(1);
    expect(mocks.webSearch).not.toHaveBeenCalled();
  });
});
