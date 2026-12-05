import { getRawRuntimeRedisClient } from './client';

/** Cluster-wide cooldown slots for opportunistic runtime maintenance sweeps. */
export const agentRuntimeSweep = {
  isAvailable(): boolean {
    return getRawRuntimeRedisClient() !== null;
  },

  async claimSlot(slotKey: string, intervalMs: number): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return false;

    const claimed = await redis.set(slotKey, String(Date.now()), 'PX', intervalMs, 'NX');
    return claimed === 'OK';
  },
};
