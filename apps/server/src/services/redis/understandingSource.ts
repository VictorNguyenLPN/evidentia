import {
  deleteUnderstandingSession,
  getUnderstandingProviderContext,
  type ProviderReference,
  putUnderstandingProviderContext,
  type SessionReference,
  type StoredUnderstandingProviderContext,
} from '@/server/services/understanding/sourceStoreOps';

import { getRawRuntimeRedisClient } from './client';

const requireRuntimeRedis = () => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) throw new Error('Redis is not available for onboarding Understanding sources');
  return redis;
};

/** Temporary onboarding Understanding provider context storage in Redis. */
export const understandingSource = {
  assertAvailable(): void {
    requireRuntimeRedis();
  },

  deleteSession(reference: SessionReference): Promise<void> {
    return deleteUnderstandingSession(requireRuntimeRedis(), reference);
  },

  get(reference: ProviderReference): Promise<StoredUnderstandingProviderContext | null> {
    return getUnderstandingProviderContext(requireRuntimeRedis(), reference);
  },

  put(input: SessionReference & StoredUnderstandingProviderContext): Promise<void> {
    return putUnderstandingProviderContext(requireRuntimeRedis(), input);
  },
};
