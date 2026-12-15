import { RequestTrigger } from '@lobechat/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PersonalChatApi } from '@/server/services/personalChatApi';

import { resolvePersonalChatTurn } from './personalChatTurn';
import type { TurnSetupDeps, TurnSetupInput } from './turnSetup';

const deps = { db: {} as TurnSetupDeps['db'], userId: 'owner', workspaceId: undefined };
const input = {
  agentConfig: { model: 'system-model' },
  appContext: { personalChatApi: true, scope: 'main' },
  trigger: RequestTrigger.Chat,
} as TurnSetupInput;

afterEach(() => vi.restoreAllMocks());

describe('personal API on a chat turn', () => {
  it('does not resolve personal credentials for an ordinary System API turn', async () => {
    const read = vi.spyOn(PersonalChatApi.prototype, 'resolveChat');
    expect(await resolvePersonalChatTurn(deps, { ...input, appContext: undefined })).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });

  it('rejects personal API requests for workspace and background turns before reading credentials', async () => {
    const read = vi.spyOn(PersonalChatApi.prototype, 'resolveChat');
    await expect(
      resolvePersonalChatTurn({ ...deps, workspaceId: 'workspace' }, input),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      resolvePersonalChatTurn(deps, { ...input, trigger: RequestTrigger.Cron }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(read).not.toHaveBeenCalled();
  });

  it('uses the persisted source for each new interactive turn', async () => {
    const pinned = { model: 'chat-model', provider: 'evidentia-personal-chat:key-revision' };
    vi.spyOn(PersonalChatApi.prototype, 'resolveChat')
      .mockResolvedValueOnce(pinned)
      .mockResolvedValueOnce(null);
    expect(await resolvePersonalChatTurn(deps, input)).toEqual(pinned);
    expect(await resolvePersonalChatTurn(deps, input)).toBeNull();
  });

  it('keeps the source of the approved turn when current settings have changed', async () => {
    const read = vi.spyOn(PersonalChatApi.prototype, 'resolveChat');
    const pinned = { model: 'chat-model', provider: 'evidentia-personal-chat:key-revision' };
    expect(
      await resolvePersonalChatTurn(deps, { ...input, personalChatContinuation: pinned }),
    ).toEqual(pinned);
    expect(
      await resolvePersonalChatTurn(deps, { ...input, personalChatContinuation: null }),
    ).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
});
