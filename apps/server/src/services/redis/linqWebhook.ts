import { getRawRuntimeRedisClient } from './client';

const claimKey = (id: string): string => `messenger:linq:webhook-id:${id}`;

/** Shared replay dedupe for Linq webhook deliveries. Returns `null` when Redis is unavailable. */
export const linqWebhook = {
  async claim(id: string, ttlSeconds: number): Promise<boolean | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const result = await redis.set(claimKey(id), '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  },

  async release(id: string): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;

    await redis.del(claimKey(id));
  },
};
