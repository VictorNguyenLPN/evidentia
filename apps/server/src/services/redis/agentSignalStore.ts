import type Redis from 'ioredis';

import { getRawRuntimeRedisClient } from './client';

interface AgentSignalRedisGlobal {
  __agentSignalRedisClient?: Redis | null;
}

const getSignalRedisClient = (): Redis | null => {
  const testRedis = (globalThis as AgentSignalRedisGlobal).__agentSignalRedisClient;
  if (testRedis !== undefined) return testRedis;

  return getRawRuntimeRedisClient();
};

const readHashWith = async (
  redis: Pick<Redis, 'hgetall'> | null,
  key: string,
): Promise<Record<string, string> | undefined> => {
  if (!redis) return undefined;

  const value = await redis.hgetall(key);
  if (!value || Object.keys(value).length === 0) return undefined;

  return value;
};

export interface WaypointCasReader {
  lrange: (key: string, start: number, stop: number) => Promise<string[]>;
  readHash: (key: string) => Promise<Record<string, string> | undefined>;
}

export type WaypointCasAttempt<T> =
  | { done: true; value: T }
  | {
      commit: {
        hdelField?: string;
        hset: Record<string, string>;
        ttlSeconds: number;
        waypointEventsKey: string;
        waypointKey: string;
      };
      done: false;
      value: T;
    };

/** Agent-signal Redis persistence: hashes, locks, receipt indexes and CAS waypoints. */
export const agentSignalStore = {
  isAvailable(): boolean {
    return getSignalRedisClient() !== null;
  },

  async readHash(key: string): Promise<Record<string, string> | undefined> {
    return readHashWith(getSignalRedisClient(), key);
  },

  async writeHash(key: string, data: Record<string, string>, ttlSeconds: number): Promise<void> {
    const redis = getSignalRedisClient();
    if (!redis || Object.keys(data).length === 0) return;

    await redis.hset(key, data);
    await redis.expire(key, ttlSeconds);
  },

  async trySetNx(key: string, ttlSeconds: number): Promise<boolean> {
    const redis = getSignalRedisClient();
    if (!redis) return false;

    const result = await redis.set(key, '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  },

  async deleteKey(key: string): Promise<void> {
    const redis = getSignalRedisClient();
    if (!redis) return;
    await redis.del(key);
  },

  async indexReceipt(
    indexKey: string,
    receiptId: string,
    createdAt: number,
    ttlSeconds: number,
  ): Promise<void> {
    const redis = getSignalRedisClient();
    if (!redis) return;

    await redis.zadd(indexKey, createdAt, receiptId);
    await redis.expire(indexKey, ttlSeconds);
  },

  async listReceiptIds(
    indexKey: string,
    options: { limit: number; sinceCreatedAt?: number; start: number },
  ): Promise<string[]> {
    const redis = getSignalRedisClient();
    if (!redis) return [];

    if (options.sinceCreatedAt === undefined) {
      return redis.zrevrange(indexKey, options.start, options.start + options.limit);
    }

    return redis.zrange(
      indexKey,
      '+inf',
      `(${options.sinceCreatedAt}`,
      'BYSCORE',
      'REV',
      'LIMIT',
      0,
      options.limit + 1,
    );
  },

  async pruneReceiptIds(indexKey: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const redis = getSignalRedisClient();
    if (!redis) return;
    await redis.zrem(indexKey, ...ids);
  },

  async readWaypointRaw(
    waypointKey: string,
    waypointEventsKey: string,
  ): Promise<{ eventEntries: string[]; hash: Record<string, string> | undefined } | null> {
    const redis = getSignalRedisClient();
    if (!redis) return null;

    const [hash, eventEntries] = await Promise.all([
      readHashWith(redis, waypointKey),
      redis.lrange(waypointEventsKey, 0, -1),
    ]);

    return { eventEntries, hash };
  },

  async appendWaypointEvent(
    waypointKey: string,
    waypointEventsKey: string,
    scopeKey: string,
    serializedSource: string,
    ttlSeconds: number,
  ): Promise<void> {
    const redis = getSignalRedisClient();
    if (!redis) return;

    await redis
      .multi()
      .rpush(waypointEventsKey, serializedSource)
      .hset(waypointKey, { scopeKey })
      .expire(waypointEventsKey, ttlSeconds)
      .expire(waypointKey, ttlSeconds)
      .exec();
  },

  async scheduleWaypointNextHop(
    waypointKey: string,
    waypointEventsKey: string,
    scopeKey: string,
    serializedNextHop: string,
    ttlSeconds: number,
  ): Promise<void> {
    const redis = getSignalRedisClient();
    if (!redis) return;

    await redis
      .multi()
      .hset(waypointKey, { nextHop: serializedNextHop, scopeKey })
      .expire(waypointEventsKey, ttlSeconds)
      .expire(waypointKey, ttlSeconds)
      .exec();
  },

  async runWaypointCas<T>(
    params: {
      actionName: string;
      maxRetries: number;
      scopeKey: string;
      watchKeys: string[];
    },
    attemptFn: (reader: WaypointCasReader) => Promise<WaypointCasAttempt<T>>,
  ): Promise<T | null> {
    const shared = getSignalRedisClient();
    if (!shared) return null;

    const casRedis = shared.duplicate();
    const reader: WaypointCasReader = {
      lrange: (key, start, stop) => casRedis.lrange(key, start, stop),
      readHash: (key) => readHashWith(casRedis, key),
    };

    try {
      for (let attempt = 0; attempt < params.maxRetries; attempt++) {
        await casRedis.watch(...params.watchKeys);
        const step = await attemptFn(reader);
        if (step.done) {
          await casRedis.unwatch();
          return step.value;
        }

        const tx = casRedis.multi();
        if (step.commit.hdelField) {
          tx.hdel(step.commit.waypointKey, step.commit.hdelField);
        }
        const result = await tx
          .hset(step.commit.waypointKey, step.commit.hset)
          .expire(step.commit.waypointEventsKey, step.commit.ttlSeconds)
          .expire(step.commit.waypointKey, step.commit.ttlSeconds)
          .exec();

        if (result) {
          return step.value;
        }
      }

      throw new Error(
        `Failed to ${params.actionName} waypoint for scope "${params.scopeKey}" after retrying`,
      );
    } finally {
      await casRedis.quit();
    }
  },
};
