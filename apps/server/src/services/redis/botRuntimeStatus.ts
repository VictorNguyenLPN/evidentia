import { getRawRuntimeRedisClient } from './client';

const BOT_RUNTIME_STATUS_KEY_PREFIX = 'bot:runtime-status';

const getRuntimeStatusKey = (runtimeKey: string): string =>
  `${BOT_RUNTIME_STATUS_KEY_PREFIX}:${runtimeKey}`;

/** Cached runtime connectivity snapshots for persistent bot gateway workers. */
export const botRuntimeStatus = {
  async getRaw(runtimeKey: string): Promise<string | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;
    return redis.get(getRuntimeStatusKey(runtimeKey));
  },

  async delete(runtimeKey: string): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    await redis.del(getRuntimeStatusKey(runtimeKey));
  },

  async setRaw(runtimeKey: string, payload: string, ttlMs?: number): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;

    const key = getRuntimeStatusKey(runtimeKey);
    if (ttlMs && ttlMs > 0) {
      await redis.set(key, payload, 'EX', Math.max(1, Math.ceil(ttlMs / 1000)));
      return;
    }

    await redis.set(key, payload);
  },
};
