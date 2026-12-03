import { getRawRuntimeRedisClient } from './client';

const STREAM_PREFIX = 'agent_runtime_stream';
const STREAM_RETENTION_SECONDS = 2 * 3600; // 2 hours

const streamKey = (operationId: string) => `${STREAM_PREFIX}:${operationId}`;

const requireClient = () => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) {
    throw new Error('Redis is not available. Please configure REDIS_URL environment variable.');
  }
  return redis;
};

export interface AppendStreamEventInput {
  operationId: string;
  serializedData: string;
  stepIndex: number;
  timestamp: number;
  type: string;
}

export type StreamRawEntry = [id: string, fields: string[]];

/** Owns `agent_runtime_stream:*` Redis Stream writes, blocking reads, ranges, and cleanup. */
export const agentRuntimeStream = {
  isAvailable(): boolean {
    return getRawRuntimeRedisClient() !== null;
  },

  async appendEvent(operationId: string, event: AppendStreamEventInput): Promise<string> {
    const redis = requireClient();
    const key = streamKey(operationId);
    const eventId = await redis.xadd(
      key,
      // Retain every event until the stream's inactivity TTL expires.
      // Count trimming makes a reconnect silently lose earlier output.
      '*',
      'type',
      event.type,
      'stepIndex',
      event.stepIndex.toString(),
      'operationId',
      event.operationId,
      'data',
      event.serializedData,
      'timestamp',
      event.timestamp.toString(),
    );
    await redis.expire(key, STREAM_RETENTION_SECONDS);
    return eventId as string;
  },

  async deleteEvents(operationId: string, eventIds: string[]): Promise<void> {
    if (eventIds.length === 0) return;
    const redis = requireClient();
    await redis.xdel(streamKey(operationId), ...eventIds);
  },

  /** Run blocking `XREAD` calls on a short-lived dedicated duplicated connection. */
  async withReader<T>(
    operationId: string,
    fn: (
      readOnce: (lastId: string, blockMs: number) => Promise<StreamRawEntry[] | null>,
    ) => Promise<T>,
  ): Promise<T> {
    const redis = requireClient();
    const key = streamKey(operationId);
    const conn = redis.duplicate();
    try {
      return await fn(async (lastId, blockMs) => {
        const results = await conn.xread('BLOCK', blockMs, 'STREAMS', key, lastId);
        if (!results || results.length === 0) return null;
        return results[0][1] as StreamRawEntry[];
      });
    } finally {
      conn.disconnect();
    }
  },

  async getLatestEntryId(operationId: string): Promise<string> {
    const redis = requireClient();
    const tail = await redis.xrevrange(streamKey(operationId), '+', '-', 'COUNT', 1);
    return tail.length > 0 ? tail[0][0] : '0';
  },

  async getRecentRawEntries(operationId: string, count: number): Promise<StreamRawEntry[]> {
    const redis = requireClient();
    return (await redis.xrevrange(
      streamKey(operationId),
      '+',
      '-',
      'COUNT',
      count,
    )) as StreamRawEntry[];
  },

  async rangeRawEntries(
    operationId: string,
    start: string,
    end: string,
    count: number,
  ): Promise<StreamRawEntry[]> {
    const redis = requireClient();
    return (await redis.xrange(
      streamKey(operationId),
      start,
      end,
      'COUNT',
      count,
    )) as StreamRawEntry[];
  },

  async deleteStream(operationId: string): Promise<void> {
    const redis = requireClient();
    await redis.del(streamKey(operationId));
  },

  async countActiveStreams(): Promise<number> {
    const redis = requireClient();
    const keys = await redis.keys(`${STREAM_PREFIX}:*`);
    return keys.length;
  },

  async quit(): Promise<void> {
    const redis = requireClient();
    await redis.quit();
  },
};
