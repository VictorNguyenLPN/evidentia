import { redisService } from '@/server/services/redis';

import {
  deleteUnderstandingSession,
  getUnderstandingProviderContext,
  MAX_SOURCE_BRIEF_LENGTH,
  type ProviderReference,
  putUnderstandingProviderContext,
  type SessionReference,
  type StoredUnderstandingProviderContext,
  type UnderstandingSourceRedisClient,
} from './sourceStoreOps';

export { MAX_SOURCE_BRIEF_LENGTH, type StoredUnderstandingProviderContext };

export class UnderstandingSourceStore {
  private readonly explicitRedis: UnderstandingSourceRedisClient | undefined;

  constructor(redis?: UnderstandingSourceRedisClient | null) {
    if (redis !== undefined) {
      if (!redis) throw new Error('Redis is not available for onboarding Understanding sources');
      this.explicitRedis = redis;
      return;
    }

    redisService.understandingSource.assertAvailable();
  }

  deleteSession(reference: SessionReference): Promise<void> {
    return this.explicitRedis
      ? deleteUnderstandingSession(this.explicitRedis, reference)
      : redisService.understandingSource.deleteSession(reference);
  }

  get(reference: ProviderReference): Promise<StoredUnderstandingProviderContext | null> {
    return this.explicitRedis
      ? getUnderstandingProviderContext(this.explicitRedis, reference)
      : redisService.understandingSource.get(reference);
  }

  put(input: SessionReference & StoredUnderstandingProviderContext): Promise<void> {
    return this.explicitRedis
      ? putUnderstandingProviderContext(this.explicitRedis, input)
      : redisService.understandingSource.put(input);
  }
}
