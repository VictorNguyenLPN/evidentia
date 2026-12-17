import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LobeChatDatabase } from '@/database/types';

import { generateEvidentiaTopicTitle } from './autoTitle';

const mocks = vi.hoisted(() => ({
  claimAutoTitle: vi.fn(),
  findById: vi.fn(),
  generateTopicTitle: vi.fn(),
  getUserSettings: vi.fn(),
  resolveAgentReference: vi.fn(),
  updateAutoTitle: vi.fn(),
}));

vi.mock('@/database/models/topic', () => ({
  TopicModel: class {
    claimAutoTitle = mocks.claimAutoTitle;
    findById = mocks.findById;
    updateAutoTitle = mocks.updateAutoTitle;
  },
}));
vi.mock('@/database/models/user', () => ({
  UserModel: class {
    getUserSettings = mocks.getUserSettings;
  },
}));
vi.mock('@/server/services/agent/resolveReference', () => ({
  resolveAgentReference: mocks.resolveAgentReference,
}));
vi.mock('./index', () => ({
  SystemAgentService: class {
    generateTopicTitle = mocks.generateTopicTitle;
  },
}));

const select = vi.fn(() => ({
  from: () => ({
    where: () => ({ orderBy: () => ({ limit: async () => [{ content: 'First question' }] }) }),
  }),
}));
const generate = () =>
  generateEvidentiaTopicTitle(
    { select } as unknown as LobeChatDatabase,
    { userId: 'owner' },
    'topic',
  );

describe('Evidentia chat title', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findById.mockResolvedValue({
      agentId: 'inbox-agent',
      title: 'First question',
      userId: 'owner',
    });
    mocks.resolveAgentReference.mockResolvedValue({ agentId: 'inbox-agent' });
    mocks.claimAutoTitle.mockResolvedValue(true);
    mocks.generateTopicTitle.mockResolvedValue('Generated title');
    mocks.updateAutoTitle.mockResolvedValue('Generated title');
  });

  it.each([{ chatUsageMode: 'economy' }, { chatUsageMode: 'high', enableAutoChatTitle: false }])(
    'keeps the initial title and skips the model with %o',
    async (general) => {
      mocks.getUserSettings.mockResolvedValue({ general });
      expect(await generate()).toBeNull();
      expect(select).not.toHaveBeenCalled();
      expect(mocks.claimAutoTitle).not.toHaveBeenCalled();
      expect(mocks.generateTopicTitle).not.toHaveBeenCalled();
    },
  );

  it.each([
    { chatUsageMode: 'balanced' },
    { chatUsageMode: 'high' },
    { chatUsageMode: 'economy', enableAutoChatTitle: true },
    {},
  ])('generates a title with %o', async (general) => {
    mocks.getUserSettings.mockResolvedValue({ general });
    expect(await generate()).toBe('Generated title');
    expect(mocks.generateTopicTitle).toHaveBeenCalledWith({
      topicId: 'topic',
      userPrompt: 'First question',
    });
    expect(mocks.updateAutoTitle).toHaveBeenCalledWith(
      'topic',
      'First question',
      'Generated title',
    );
  });
});
