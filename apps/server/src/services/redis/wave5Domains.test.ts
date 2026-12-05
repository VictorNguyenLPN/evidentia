// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  rawRedis: null as Record<string, any> | null,
}));

vi.mock('@/server/modules/Redis/agentRuntime', () => ({
  getAgentRuntimeRedisClient: () => state.rawRedis,
}));

const { redisService } = await import('./index');

describe('Wave I1-5 Redis domain services', () => {
  beforeEach(() => {
    state.rawRedis = null;
    (globalThis as { __agentSignalRedisClient?: unknown }).__agentSignalRedisClient = undefined;
    vi.clearAllMocks();
  });

  it('agentRuntime reports availability from raw runtime Redis', () => {
    expect(redisService.agentRuntime.isAvailable()).toBe(false);
    state.rawRedis = {};
    expect(redisService.agentRuntime.isAvailable()).toBe(true);
  });

  it('agentToolResults.publishToolResult writes lpush + expire under tool_result:*', async () => {
    const payload = { content: 'ok', success: true, toolCallId: 'call-1' };
    expect(await redisService.agentToolResults.publishToolResult(payload)).toBe('unavailable');

    const exec = vi.fn().mockResolvedValue([]);
    const expire = vi.fn();
    const lpush = vi.fn();
    const pipelineObj = { exec, expire, lpush };
    expire.mockReturnValue(pipelineObj);
    lpush.mockReturnValue(pipelineObj);
    state.rawRedis = { pipeline: vi.fn(() => pipelineObj) };

    expect(await redisService.agentToolResults.publishToolResult(payload, 90)).toBe('ok');
    expect(lpush).toHaveBeenCalledWith('tool_result:call-1', JSON.stringify(payload));
    expect(expire).toHaveBeenCalledWith('tool_result:call-1', 90);
    expect(exec).toHaveBeenCalledTimes(1);
  });

  it('taskResultCallback surfaces unavailable and delegates recovery queries', async () => {
    expect(redisService.taskResultCallback.isAvailable()).toBe(false);
    await expect(redisService.taskResultCallback.findRecoverableScopes()).rejects.toThrow(
      'Redis is required for task result callbacks',
    );

    const zrange = vi.fn().mockResolvedValue([]);
    state.rawRedis = { zrange };
    expect(redisService.taskResultCallback.isAvailable()).toBe(true);
    expect(await redisService.taskResultCallback.findRecoverableScopes()).toEqual([]);
  });

  it('agentSignalStore respects __agentSignalRedisClient override and reads/writes hashes', async () => {
    const hgetall = vi.fn().mockResolvedValue({ state: 'active' });
    const hset = vi.fn().mockResolvedValue(1);
    const expire = vi.fn().mockResolvedValue(1);
    (globalThis as { __agentSignalRedisClient?: unknown }).__agentSignalRedisClient = {
      expire,
      hgetall,
      hset,
    };

    expect(redisService.agentSignalStore.isAvailable()).toBe(true);
    expect(await redisService.agentSignalStore.readHash('k')).toEqual({ state: 'active' });
    await redisService.agentSignalStore.writeHash('k', { state: 'done' }, 60);
    expect(hset).toHaveBeenCalledWith('k', { state: 'done' });
    expect(expire).toHaveBeenCalledWith('k', 60);
  });

  it('llmRelay checks availability and owner safely when Redis is missing', async () => {
    expect(redisService.llmRelay.isAvailable()).toBe(false);
    expect(await redisService.llmRelay.getOpenOwner('call-1')).toBeUndefined();
    expect(redisService.llmRelay.createStreamReader('call-1')).toBeNull();
  });
});
