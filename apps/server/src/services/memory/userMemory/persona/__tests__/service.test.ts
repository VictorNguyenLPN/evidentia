// @vitest-environment node
import { type LobeChatDatabase } from '@lobechat/database';
import { users, userSettings } from '@lobechat/database/schemas';
import { getTestDB } from '@lobechat/database/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserPersonaModel } from '@/database/models/userMemory/persona';
import { initModelRuntimeFromDB } from '@/server/modules/ModelRuntime';

import { UserPersonaService } from '../service';

vi.mock('@/server/globalConfig/parseMemoryExtractionConfig', () => ({
  parseMemoryExtractionConfig: () => ({ agentPersonaWriter: { language: 'English' } }),
}));

vi.mock('@/server/modules/ModelRuntime', () => ({
  initModelRuntimeFromDB: vi.fn(),
}));

const structuredResult = {
  diff: '- updated',
  memoryIds: ['mem-1'],
  persona: '# Persona',
  reasoning: 'reason',
  sourceIds: ['src-1'],
  summary: 'summary',
};

const toolCall = vi.fn().mockResolvedValue(structuredResult);

vi.mock('@lobechat/memory-user-memory', () => ({
  UserPersonaExtractor: vi.fn().mockImplementation(function () {
    return {
      toolCall,
    };
  }),
}));

let db: LobeChatDatabase;
const userId = 'user-persona-service';

beforeEach(async () => {
  toolCall.mockClear();
  vi.mocked(initModelRuntimeFromDB).mockReset();
  db = await getTestDB();

  await db.delete(users);
  await db.insert(users).values({ id: userId });
});

describe('UserPersonaService', () => {
  it('composes and persists persona via agent', async () => {
    const service = new UserPersonaService(db);
    const result = await service.composeWriting({
      personaNotes: '- note',
      recentEvents: '- event',
      retrievedMemories: '- mem',
      userId,
      username: 'User',
    });

    expect(toolCall).toHaveBeenCalledWith(
      expect.objectContaining({
        language: 'English',
        username: 'User',
      }),
    );
    expect(result.document.persona).toBe('# Persona');

    const model = new UserPersonaModel(db, userId);
    const latest = await model.getLatestPersonaDocument();
    expect(latest?.version).toBe(1);
  });

  it('passes existing persona baseline on subsequent runs', async () => {
    const service = new UserPersonaService(db);
    await service.composeWriting({ userId, username: 'User' });
    await service.composeWriting({ userId, username: 'User' });

    expect(toolCall).toHaveBeenLastCalledWith(
      expect.objectContaining({
        existingPersona: '# Persona',
      }),
    );
  });

  it('uses the Flash provider the user picked for the persona writer', async () => {
    await db.insert(userSettings).values({
      id: userId,
      systemAgent: { roles: { flash: { model: 'claude-mock', provider: 'anthropic' } } },
    });

    await new UserPersonaService(db).composeWriting({ userId, username: 'User' });

    expect(initModelRuntimeFromDB).toHaveBeenCalledWith(db, userId, 'anthropic');
  });
});
