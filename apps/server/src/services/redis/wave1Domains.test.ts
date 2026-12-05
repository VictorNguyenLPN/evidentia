import { beforeEach, describe, expect, it, vi } from 'vitest';

import { redisService } from './index';

const mocks = vi.hoisted(() => {
  const pubSubHandlers = new Map<string, Set<(...args: any[]) => void>>();
  const dedicatedRedis = {
    connect: vi.fn(async () => undefined),
    on: vi.fn((event: string, fn: (...args: any[]) => void) => {
      const set = pubSubHandlers.get(event) ?? new Set();
      set.add(fn);
      pubSubHandlers.set(event, set);
    }),
    publish: vi.fn(async () => 1),
    quit: vi.fn(async () => 'OK'),
    removeListener: vi.fn((event: string, fn: (...args: any[]) => void) => {
      pubSubHandlers.get(event)?.delete(fn);
    }),
    subscribe: vi.fn(async () => 1),
    unsubscribe: vi.fn(async () => 0),
  };
  return {
    dedicatedRedis,
    defaultAvailable: true,
    defaultConfigEnabled: true,
    defaultPrefix: 'lobechat',
    defaultRedis: {
      del: vi.fn(),
      get: vi.fn(),
      mget: vi.fn(),
      scan: vi.fn(),
      set: vi.fn(),
      ttl: vi.fn(),
    },
    emitPubSub: (channel: string, message: string) => {
      for (const fn of pubSubHandlers.get('message') ?? []) fn(channel, message);
    },
    prefixedRedis: {
      get: vi.fn(),
    },
    useNullDefaultRedis: false,
    useNullPrefixedRedis: false,
  };
});

vi.mock('./client', () => ({
  createDedicatedRedisConnection: () => (mocks.defaultAvailable ? mocks.dedicatedRedis : null),
  getDefaultRedisClient: async () => (mocks.useNullDefaultRedis ? null : mocks.defaultRedis),
  getDefaultRedisPrefix: () => mocks.defaultPrefix,
  getLegacyPrefixedRedisClient: async () =>
    mocks.useNullPrefixedRedis ? null : mocks.prefixedRedis,
  getRawRuntimeRedisClient: () => null,
  getRedisServiceClient: async () => null,
  isDefaultRedisAvailable: () => mocks.defaultAvailable,
  isDefaultRedisConfigEnabled: () => mocks.defaultConfigEnabled,
}));

describe('Redis Wave I1-1 domains', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.defaultAvailable = true;
    mocks.defaultConfigEnabled = true;
    mocks.defaultPrefix = 'lobechat';
    mocks.useNullDefaultRedis = false;
    mocks.useNullPrefixedRedis = false;
  });

  it('reads home brief and agent welcome JSON from prefixed aiGeneration keys', async () => {
    mocks.prefixedRedis.get
      .mockResolvedValueOnce(JSON.stringify({ pairs: [{ hint: 'h', welcome: 'w' }] }))
      .mockResolvedValueOnce(JSON.stringify({ welcomeMessage: 'hi' }));

    await expect(redisService.aiGeneration.getHomeBrief('user_1')).resolves.toEqual({
      pairs: [{ hint: 'h', welcome: 'w' }],
    });
    expect(mocks.prefixedRedis.get).toHaveBeenCalledWith('home_brief:user_1');

    await expect(redisService.aiGeneration.getAgentWelcome('agt_1')).resolves.toEqual({
      welcomeMessage: 'hi',
    });
    expect(mocks.prefixedRedis.get).toHaveBeenCalledWith('agent_welcome:agt_1');
  });

  it('caches s3 presigned preview URLs under the legacy key format and fails open', async () => {
    mocks.defaultRedis.get.mockResolvedValueOnce('https://cached.example.com/a.png');
    await expect(redisService.s3PreviewUrl.get('a.png', 7200)).resolves.toBe(
      'https://cached.example.com/a.png',
    );
    expect(mocks.defaultRedis.get).toHaveBeenCalledWith('file:presigned-preview:7200:a.png');

    await redisService.s3PreviewUrl.set('a.png', 7200, 'https://signed.example.com/a.png', 3600);
    expect(mocks.defaultRedis.set).toHaveBeenCalledWith(
      'file:presigned-preview:7200:a.png',
      'https://signed.example.com/a.png',
      { ex: 3600 },
    );

    mocks.defaultRedis.get.mockRejectedValueOnce(new Error('boom'));
    await expect(redisService.s3PreviewUrl.get('a.png', 7200)).resolves.toBeNull();
  });

  it('distinguishes unavailable Redis from missing snapshot keys for runtimeConfig', async () => {
    mocks.useNullDefaultRedis = true;
    await expect(redisService.runtimeConfig.readSnapshotRaw('k1')).resolves.toEqual({
      status: 'unavailable',
    });

    mocks.useNullDefaultRedis = false;
    mocks.defaultRedis.get.mockResolvedValueOnce(null);
    await expect(redisService.runtimeConfig.readSnapshotRaw('k1')).resolves.toEqual({
      raw: null,
      status: 'ok',
    });
  });

  it('publishes and unsubscribes onboarding progress messages on the prefixed channel', async () => {
    const received: string[] = [];
    const sub = await redisService.onboardingProgress.subscribe('topic_1', (raw) =>
      received.push(raw),
    );
    expect(sub).toBeDefined();
    expect(mocks.dedicatedRedis.subscribe).toHaveBeenCalledWith(
      'lobechat:onboarding-generation-progress:topic_1',
    );

    mocks.emitPubSub('other:channel', 'ignored');
    mocks.emitPubSub('lobechat:onboarding-generation-progress:topic_1', '{"eventId":"e1"}');
    expect(received).toEqual(['{"eventId":"e1"}']);

    await sub!.unsubscribe();
    expect(mocks.dedicatedRedis.unsubscribe).toHaveBeenCalledWith(
      'lobechat:onboarding-generation-progress:topic_1',
    );
    expect(mocks.dedicatedRedis.quit).toHaveBeenCalledTimes(1);

    await redisService.onboardingProgress.publish('topic_1', '{"ok":true}');
    expect(mocks.dedicatedRedis.publish).toHaveBeenCalledWith(
      'lobechat:onboarding-generation-progress:topic_1',
      '{"ok":true}',
    );
  });

  it('checks workflow run guard cleanly when Redis is disabled', async () => {
    mocks.useNullDefaultRedis = true;
    await expect(
      redisService.workflowRunGuard.assertAllowed({ workflowPath: 'api/workflows/test' }),
    ).resolves.toBeUndefined();
  });
});
