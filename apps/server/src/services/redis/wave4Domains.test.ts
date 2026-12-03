// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  createIoRedisState: vi.fn((opts: Record<string, unknown>) => ({ opts })),
  rawRedis: null as Record<string, any> | null,
}));

vi.mock('@/server/modules/AgentRuntime/redis', () => ({
  getAgentRuntimeRedisClient: () => state.rawRedis,
}));

vi.mock('@chat-adapter/state-ioredis', () => ({
  createIoRedisState: state.createIoRedisState,
}));

const { redisService } = await import('./index');

describe('Wave I1-4 Redis domain services', () => {
  beforeEach(() => {
    state.rawRedis = null;
    vi.clearAllMocks();
  });

  it('botRuntimeStatus delegates get, set with/without ttl, and delete under bot:runtime-status:*', async () => {
    expect(await redisService.botRuntimeStatus.getRaw('slack:app-1')).toBeNull();

    const set = vi.fn().mockResolvedValue('OK');
    const get = vi.fn().mockResolvedValue('{"status":"connected"}');
    const del = vi.fn().mockResolvedValue(1);
    state.rawRedis = { del, get, set };

    await redisService.botRuntimeStatus.setRaw('slack:app-1', '{"status":"connected"}', 2500);
    expect(set).toHaveBeenCalledWith(
      'bot:runtime-status:slack:app-1',
      '{"status":"connected"}',
      'EX',
      3,
    );

    await redisService.botRuntimeStatus.setRaw('slack:app-1', '{"status":"disconnected"}');
    expect(set).toHaveBeenCalledWith('bot:runtime-status:slack:app-1', '{"status":"disconnected"}');

    expect(await redisService.botRuntimeStatus.getRaw('slack:app-1')).toBe(
      '{"status":"connected"}',
    );
    await redisService.botRuntimeStatus.delete('slack:app-1');
    expect(del).toHaveBeenCalledWith('bot:runtime-status:slack:app-1');
  });

  it('botConnectQueue preserves error on push when Redis is missing and operates on connect_queue hash', async () => {
    await expect(redisService.botConnectQueue.push('slack:a', '{}')).rejects.toThrow(
      'Redis is not available, cannot enqueue bot connect request',
    );
    expect(await redisService.botConnectQueue.getAll()).toBeNull();

    const hset = vi.fn().mockResolvedValue(1);
    const hgetall = vi.fn().mockResolvedValue({ 'slack:a': '{}' });
    const hdel = vi.fn().mockResolvedValue(1);
    state.rawRedis = { hdel, hgetall, hset };

    await redisService.botConnectQueue.push('slack:a', '{}');
    expect(hset).toHaveBeenCalledWith('bot:gateway:connect_queue', 'slack:a', '{}');
    expect(await redisService.botConnectQueue.getAll()).toEqual({ 'slack:a': '{}' });

    await redisService.botConnectQueue.removeFields('slack:a');
    expect(hdel).toHaveBeenCalledWith('bot:gateway:connect_queue', 'slack:a');
  });

  it('botChatState dedupes error listeners on createStateAdapter and claims webhook reconcile slot', async () => {
    expect(await redisService.botChatState.createStateAdapter()).toBeUndefined();
    expect(await redisService.botChatState.claimWebhookReconcileSlot('tg:app', 300_000)).toBeNull();

    const on = vi.fn();
    const set = vi.fn().mockResolvedValue('OK');
    state.rawRedis = { on, set };

    await redisService.botChatState.createStateAdapter({ keyPrefix: 'chat-sdk:a', logger: {} });
    const passedClient = state.createIoRedisState.mock.calls[0]?.[0]?.client as {
      on: (event: string, listener: () => void) => void;
    };
    passedClient.on('error', () => {});
    passedClient.on('error', () => {});
    expect(on).toHaveBeenCalledTimes(1);

    expect(await redisService.botChatState.claimWebhookReconcileSlot('tg:app', 300_000)).toBe(true);
    expect(set).toHaveBeenCalledWith('bot:webhook-reconcile:tg:app', '1', 'EX', 300, 'NX');
  });

  it('botPairing returns redis-unavailable / null safely when Redis is missing', async () => {
    expect(
      await redisService.botPairing.createOrGetRequest({
        applicant: {
          applicantUserId: 'u-1',
          replyLocale: 'en-US',
          threadId: 'tg:dm:1',
        },
        applicationId: 'app-1',
        platform: 'telegram',
      }),
    ).toEqual({ status: 'redis-unavailable' });

    expect(
      await redisService.botPairing.peekRequest({
        applicationId: 'app-1',
        code: 'ABCD2345',
        platform: 'telegram',
      }),
    ).toBeNull();
  });
});
