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

describe('Redis Wave I1-2 domains', () => {
  beforeEach(() => {
    state.runtimeRedis = null;
  });

  it('stores and consumes connector and messenger OAuth states under legacy keys', async () => {
    const store = new Map<string, string>();
    state.runtimeRedis = {
      del: vi.fn(async (key: string) => (store.delete(key) ? 1 : 0)),
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      set: vi.fn(async (key: string, value: string) => {
        store.set(key, value);
        return 'OK';
      }),
    };

    await redisService.connectorOAuth.saveState('s1', { connectorId: 'c1' });
    expect(state.runtimeRedis.set).toHaveBeenCalledWith(
      'connector:oauth-state:s1',
      JSON.stringify({ connectorId: 'c1' }),
      'EX',
      600,
    );
    await expect(redisService.connectorOAuth.consumeState('s1')).resolves.toEqual({
      connectorId: 'c1',
    });
    await expect(redisService.connectorOAuth.consumeState('s1')).resolves.toBeNull();

    await redisService.messengerOAuth.saveSlackState('s2', { lobeUserId: 'u1' });
    expect(state.runtimeRedis.set).toHaveBeenLastCalledWith(
      'messenger:slack-oauth-state:s2',
      JSON.stringify({ lobeUserId: 'u1' }),
      'EX',
      600,
    );
    await expect(redisService.messengerOAuth.consumeSlackState('s2')).resolves.toEqual({
      lobeUserId: 'u1',
    });
  });

  it('preserves fail-open / fail-closed semantics on scm, linqWebhook, and sweep claims', async () => {
    await expect(redisService.scm.claimWakeDebounce('cr1', 60)).resolves.toBe(true);
    await expect(redisService.scm.claimDeliveryPrune()).resolves.toBe(false);
    await expect(redisService.linqWebhook.claim('evt1', 60)).resolves.toBeNull();
    expect(redisService.agentRuntimeSweep.isAvailable()).toBe(false);
    await expect(redisService.agentRuntimeSweep.claimSlot('slot', 1000)).resolves.toBe(false);
    expect(redisService.vent.createLedger()).toBeUndefined();
  });

  it('throws on unavailable runtime Redis for understandingSource and delegates when present', async () => {
    expect(() => redisService.understandingSource.assertAvailable()).toThrow(
      'Redis is not available for onboarding Understanding sources',
    );

    const exec = vi.fn(async () => []);
    const expire = vi.fn(() => ({ exec }));
    const hset = vi.fn(() => ({ expire }));
    state.runtimeRedis = {
      del: vi.fn(async () => 1),
      hget: vi.fn(async () => null),
      multi: vi.fn(() => ({ hset })),
    };

    expect(() => redisService.understandingSource.assertAvailable()).not.toThrow();
    await redisService.understandingSource.deleteSession({ sessionId: 'sess1', userId: 'u1' });
    expect(state.runtimeRedis.del).toHaveBeenCalledTimes(1);
  });
});
