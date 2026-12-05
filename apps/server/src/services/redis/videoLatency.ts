import { getDefaultRedisClient } from './client';

const CACHE_KEY_PREFIX = 'video:avg_latency';
const CACHE_TTL_SECONDS = 300; // 5 minutes

export interface VideoLatencyModelRef {
  model: string;
  provider: string;
}

const getModelKey = ({ model, provider }: VideoLatencyModelRef) => `${provider}\0${model}`;

const getCacheKey = ({ model, provider }: VideoLatencyModelRef) =>
  `${CACHE_KEY_PREFIX}:${provider}:${model}`;

/** Cached recent trimmed-average generation latencies for video models. */
export const videoLatency = {
  async getCached(refs: VideoLatencyModelRef[]): Promise<Map<string, number | null>> {
    const cached = new Map<string, number | null>();
    if (refs.length === 0) return cached;

    try {
      const redis = await getDefaultRedisClient();
      if (!redis) return cached;

      const values = await redis.mget(...refs.map(getCacheKey));
      values.forEach((value, index) => {
        if (value === null || value === undefined) return;
        cached.set(getModelKey(refs[index]), value === 'null' ? null : Number(value));
      });
    } catch {
      // Cache read failed, fall through to the database
    }

    return cached;
  },

  async cacheLatencies(
    refs: VideoLatencyModelRef[],
    latencies: Map<string, number | null>,
  ): Promise<void> {
    if (refs.length === 0) return;

    let redis: Awaited<ReturnType<typeof getDefaultRedisClient>> = null;
    try {
      redis = await getDefaultRedisClient();
    } catch {
      return;
    }
    if (!redis) return;

    await Promise.all(
      refs.map(async (ref) => {
        try {
          const latency = latencies.get(getModelKey(ref));
          await redis.set(getCacheKey(ref), String(latency ?? 'null'), { ex: CACHE_TTL_SECONDS });
        } catch {
          // Cache write failed, ignore
        }
      }),
    );
  },
};
