import { beforeEach, describe, expect, it, vi } from 'vitest';

import { redisService } from './index';

const state = vi.hoisted(() => ({
  runtimeRedis: null as any,
}));

vi.mock('./client', () => ({
  createDedicatedRedisConnection: () => null,
  getDefaultRedisClient: async () => null,
  getDefaultRedisPrefix: () => 'lobechat',
  getLegacyPrefixedRedisClient: async () => null,
  getRawRuntimeRedisClient: () => state.runtimeRedis,
  getRedisServiceClient: async () => null,
  isDefaultRedisAvailable: () => false,
  isDefaultRedisConfigEnabled: () => false,
}));

describe('Redis Wave I1-3 domains', () => {
  beforeEach(() => {
    state.runtimeRedis = null;
  });

  it('tracks bot reaction and composition caches with Redis-absent memory signals', async () => {
    await expect(
      redisService.botReaction.readFeishuIds('feishu', 'app1', 'm1'),
    ).resolves.toBeUndefined();
    await expect(
      redisService.botReaction.writeFeishuIds('feishu', 'app1', 'm1', ['r1'], 60),
    ).resolves.toBe(false);
    await expect(
      redisService.botChatComposition.readSoloVerdict('discord', 'app1', 't1'),
    ).resolves.toEqual({
      available: false,
    });

    const store = new Map<string, string>();
    state.runtimeRedis = {
      del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value);
        return 'OK';
      }),
    };

    await redisService.botReaction.saveReaction('slack', 'app1', 'm1', { emoji: 'eyes' }, 1800);
    await expect(redisService.botReaction.getReaction('slack', 'app1', 'm1')).resolves.toEqual({
      emoji: 'eyes',
    });

    await redisService.botChatComposition.writeSoloVerdict('discord', 'app1', 't1', true, 60);
    await expect(
      redisService.botChatComposition.readSoloVerdict('discord', 'app1', 't1'),
    ).resolves.toEqual({
      available: true,
      solo: true,
    });
  });

  it('deletes all three WeChat window keys via clearAccount', async () => {
    const del = vi.fn(async () => 3);
    state.runtimeRedis = { del };

    await redisService.wechatWindow.clearAccount('app_wx', 'tenant_1');
    expect(del).toHaveBeenCalledWith(
      'wechat:ctx-token:app_wx:tenant_1',
      'wechat:ctx-window:app_wx:tenant_1',
      'wechat:pending-push:app_wx:tenant_1',
    );
  });
});
