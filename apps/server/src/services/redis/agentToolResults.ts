import {
  type McpInvocationIdentity,
  mcpInvocationKey,
  mcpTransportCallId,
} from '@lobechat/mcp-elicitation/transport';

import {
  type ToolResultPayload,
  ToolResultWaiter,
} from '@/server/modules/AgentRuntime/ToolResultWaiter';

import { getRawRuntimeRedisClient } from './client';

const DEFAULT_TOOL_RESULT_TTL_SECONDS = 120;

export interface ToolResultWaiterHandle {
  cancel: (toolCallId: string) => Promise<void>;
  close: () => void;
  waitForResult: (toolCallId: string, timeoutMs: number) => Promise<ToolResultPayload | null>;
  waitForResults: (
    toolCallIds: string[],
    timeoutMs: number,
  ) => Promise<Array<ToolResultPayload | null>>;
}

/** Owns the legacy runtime waiter's wire key, TTL and first-delivery policy. */
export const agentToolResults = {
  createWaiter(): ToolResultWaiterHandle | null {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    // BLPOP holds the underlying socket, so each waiter uses a dedicated duplicate connection.
    const blockingClient = redis.duplicate();
    const waiter = new ToolResultWaiter(blockingClient, redis);

    return {
      cancel: (toolCallId) => waiter.cancel(toolCallId),
      close: () => {
        blockingClient.disconnect();
      },
      waitForResult: (toolCallId, timeoutMs) => waiter.waitForResult(toolCallId, timeoutMs),
      waitForResults: (toolCallIds, timeoutMs) => waiter.waitForResults(toolCallIds, timeoutMs),
    };
  },

  async publishMcpResult(scope: McpInvocationIdentity, result: ToolResultPayload) {
    const redis = getRawRuntimeRedisClient();
    if (!redis) throw new Error('Redis is unavailable for MCP tool completion');
    if (result.toolCallId !== scope.toolCallId) throw new Error('MCP result invocation mismatch');
    await redis.eval(
      `
      if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
      redis.call('LPUSH', KEYS[2], ARGV[1])
      redis.call('EXPIRE', KEYS[2], 300)
      redis.call('SET', KEYS[1], '1', 'EX', 300)
      return 1
    `,
      2,
      `tool_result:mcp-delivered:${mcpInvocationKey(scope)}`,
      `tool_result:${mcpTransportCallId(scope)}`,
      JSON.stringify(result),
    );
  },

  async publishToolResult(
    payload: ToolResultPayload,
    ttlSeconds = DEFAULT_TOOL_RESULT_TTL_SECONDS,
  ): Promise<'ok' | 'unavailable'> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return 'unavailable';

    const key = `tool_result:${payload.toolCallId}`;
    await redis.pipeline().lpush(key, JSON.stringify(payload)).expire(key, ttlSeconds).exec();
    return 'ok';
  },
};
