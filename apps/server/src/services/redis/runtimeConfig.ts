import debug from 'debug';

import { getDefaultRedisClient, isDefaultRedisConfigEnabled } from './client';

const log = debug('lobe-server:redis:runtime-config');

export type RuntimeConfigSnapshotRead =
  { raw: string | null; status: 'ok' } | { status: 'unavailable' };

/** Redis-backed runtime config snapshot reader. */
export const runtimeConfig = {
  isEnabled(): boolean {
    return isDefaultRedisConfigEnabled();
  },

  async readSnapshotRaw(storageKey: string): Promise<RuntimeConfigSnapshotRead> {
    try {
      const redis = await getDefaultRedisClient();
      if (!redis) return { status: 'unavailable' };

      return { raw: await redis.get(storageKey), status: 'ok' };
    } catch (error) {
      log('Failed to read runtime config from Redis for key=%s: %O', storageKey, error);
      console.error('[RuntimeConfig] Failed to read runtime config from Redis:', error);
      return { status: 'unavailable' };
    }
  },
};
