import { createRedisVentLedger, type VentLedger } from '@/server/services/vent/redisLedger';

import { getRawRuntimeRedisClient } from './client';

/** Redis-backed per-run vent ledger when runtime Redis is available. */
export const vent = {
  createLedger(): VentLedger | undefined {
    const redis = getRawRuntimeRedisClient();
    return redis ? createRedisVentLedger(redis) : undefined;
  },
};
