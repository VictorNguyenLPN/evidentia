// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ redis: null as any }));

vi.mock('@/server/modules/Redis/agentRuntime', () => ({
  getAgentRuntimeRedisClient: () => state.redis,
}));

const { redisService } = await import('./index');

describe('redisService wave6 agentRuntime domains', () => {
  beforeEach(() => {
    state.redis = null;
  });

  it('fails fast when the runtime Redis client is unavailable', async () => {
    expect(redisService.agentRuntimeState.isAvailable()).toBe(false);
    expect(redisService.agentRuntimeStream.isAvailable()).toBe(false);
    expect(redisService.agentToolResults.createWaiter()).toBeNull();

    await expect(redisService.agentRuntimeState.getState('op-missing')).rejects.toThrow(
      'Redis is not available. Please configure REDIS_URL environment variable.',
    );
    await expect(redisService.agentRuntimeStream.getLatestEntryId('op-missing')).rejects.toThrow(
      'Redis is not available. Please configure REDIS_URL environment variable.',
    );
  });

  it('preserves state pipelines, step history, metadata, and owned locks in agentRuntimeState', async () => {
    const pipeline = {
      exec: vi.fn().mockResolvedValue([]),
      expire: vi.fn().mockReturnThis(),
      hmset: vi.fn().mockReturnThis(),
      lpush: vi.fn().mockReturnThis(),
      ltrim: vi.fn().mockReturnThis(),
      setex: vi.fn().mockReturnThis(),
    };
    state.redis = {
      del: vi.fn().mockResolvedValue(1),
      eval: vi.fn().mockResolvedValue(1),
      exists: vi.fn().mockResolvedValue(1),
      expire: vi.fn().mockResolvedValue(1),
      get: vi.fn().mockResolvedValue('{"status":"running"}'),
      hget: vi.fn().mockResolvedValue('running'),
      hgetall: vi.fn().mockResolvedValue({ status: 'running' }),
      hmset: vi.fn().mockResolvedValue('OK'),
      keys: vi.fn().mockResolvedValue(['agent_runtime_state:op-1']),
      lrange: vi.fn().mockResolvedValue(['{"stepIndex":0}']),
      multi: vi.fn(() => pipeline),
      quit: vi.fn().mockResolvedValue('OK'),
      setex: vi.fn().mockResolvedValue('OK'),
    };

    expect(redisService.agentRuntimeState.isAvailable()).toBe(true);

    await redisService.agentRuntimeState.saveStateAndMetadata('op-1', '{"status":"done"}', {
      status: 'done',
    });
    expect(pipeline.setex).toHaveBeenCalledWith(
      'agent_runtime_state:op-1',
      7200,
      '{"status":"done"}',
    );
    expect(pipeline.hmset).toHaveBeenCalledWith('agent_runtime_meta:op-1', { status: 'done' });
    expect(pipeline.exec).toHaveBeenCalledTimes(1);

    await redisService.agentRuntimeState.saveStepAndMetadata('op-1', '{"s":1}', '{"step":1}', {
      status: 'running',
    });
    expect(pipeline.lpush).toHaveBeenCalledWith('agent_runtime_steps:op-1', '{"step":1}');
    expect(pipeline.ltrim).toHaveBeenCalledWith('agent_runtime_steps:op-1', 0, 199);

    expect(await redisService.agentRuntimeState.listActiveOperationIds()).toEqual(['op-1']);
    expect(await redisService.agentRuntimeState.tryClaimStepLock('op-1', 35, 'owner-1')).toBe(true);
    expect(await redisService.agentRuntimeState.refreshStepLock('op-1', 35, 'owner-1')).toBe(true);
    await redisService.agentRuntimeState.clearInlineResume('op-1', 'owner-1');
    await redisService.agentRuntimeState.releaseStepLock('op-1', 'owner-1');
    expect(state.redis.eval).toHaveBeenCalledTimes(4);

    await redisService.agentRuntimeState.quit();
    expect(state.redis.quit).toHaveBeenCalledTimes(1);
  });

  it('scopes blocking XREAD connections and manages stream lifecycle in agentRuntimeStream', async () => {
    const conn = {
      disconnect: vi.fn(),
      xread: vi
        .fn()
        .mockResolvedValue([['agent_runtime_stream:op-1', [['1-0', ['type', 'done']]]]]),
    };
    state.redis = {
      del: vi.fn().mockResolvedValue(1),
      duplicate: vi.fn(() => conn),
      expire: vi.fn().mockResolvedValue(1),
      keys: vi.fn().mockResolvedValue(['agent_runtime_stream:op-1']),
      quit: vi.fn().mockResolvedValue('OK'),
      xadd: vi.fn().mockResolvedValue('1-0'),
      xdel: vi.fn().mockResolvedValue(1),
      xrange: vi.fn().mockResolvedValue([]),
      xrevrange: vi.fn().mockResolvedValue([['1-0', ['type', 'done']]]),
    };

    const eventId = await redisService.agentRuntimeStream.appendEvent('op-1', {
      operationId: 'op-1',
      serializedData: '{"ok":true}',
      stepIndex: 1,
      timestamp: 123,
      type: 'step_complete',
    });
    expect(eventId).toBe('1-0');
    expect(state.redis.expire).toHaveBeenCalledWith('agent_runtime_stream:op-1', 7200);

    const entries = await redisService.agentRuntimeStream.withReader('op-1', (readOnce) =>
      readOnce('0', 500),
    );
    expect(entries).toEqual([['1-0', ['type', 'done']]]);
    expect(conn.xread).toHaveBeenCalledWith(
      'BLOCK',
      500,
      'STREAMS',
      'agent_runtime_stream:op-1',
      '0',
    );
    expect(conn.disconnect).toHaveBeenCalledTimes(1);

    await redisService.agentRuntimeStream.deleteEvents('op-1', []);
    expect(state.redis.xdel).not.toHaveBeenCalled();
    await redisService.agentRuntimeStream.deleteEvents('op-1', ['1-0']);
    expect(state.redis.xdel).toHaveBeenCalledWith('agent_runtime_stream:op-1', '1-0');
    expect(await redisService.agentRuntimeStream.countActiveStreams()).toBe(1);
  });

  it('creates and closes blocking waiter handles via agentToolResults.createWaiter', async () => {
    const pipeline = {
      exec: vi.fn().mockResolvedValue([]),
      expire: vi.fn().mockReturnThis(),
      lpush: vi.fn().mockReturnThis(),
    };
    const blockingClient = {
      blpop: vi
        .fn()
        .mockResolvedValue([
          'tool_result:call-1',
          JSON.stringify({ content: 'ok', success: true, toolCallId: 'call-1' }),
        ]),
      disconnect: vi.fn(),
    };
    state.redis = {
      duplicate: vi.fn(() => blockingClient),
      pipeline: vi.fn(() => pipeline),
    };

    const waiter = redisService.agentToolResults.createWaiter();
    expect(waiter).not.toBeNull();
    const res = await waiter!.waitForResult('call-1', 5000);
    expect(res).toEqual({ content: 'ok', success: true, toolCallId: 'call-1' });

    await waiter!.cancel('call-1');
    expect(pipeline.lpush).toHaveBeenCalledWith('tool_result:call-1', '__tool_result_cancelled__');
    expect(pipeline.expire).toHaveBeenCalledWith('tool_result:call-1', 60);

    waiter!.close();
    expect(blockingClient.disconnect).toHaveBeenCalledTimes(1);
  });
});
