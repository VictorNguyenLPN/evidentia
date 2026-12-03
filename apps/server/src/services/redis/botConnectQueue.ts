import { getRawRuntimeRedisClient } from './client';

const QUEUE_KEY = 'bot:gateway:connect_queue';

/** Gateway connect-request queue consumed by serverless bot cron workers. */
export const botConnectQueue = {
  async push(field: string, serializedEntry: string): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) {
      throw new Error('Redis is not available, cannot enqueue bot connect request');
    }
    await redis.hset(QUEUE_KEY, field, serializedEntry);
  },

  async getAll(): Promise<Record<string, string> | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;
    return redis.hgetall(QUEUE_KEY);
  },

  async removeFields(...fields: string[]): Promise<void> {
    if (fields.length === 0) return;
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    await redis.hdel(QUEUE_KEY, ...fields);
  },
};
