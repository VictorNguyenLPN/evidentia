import debug from 'debug';

import { getDefaultRedisClient } from './client';

const log = debug('lobe-server:redis:s3-preview-url');

const PRESIGNED_PREVIEW_CACHE_KEY_PREFIX = 'file:presigned-preview:';

const createCacheKey = (key: string, expiresIn: number) =>
  `${PRESIGNED_PREVIEW_CACHE_KEY_PREFIX}${expiresIn}:${key}`;

/** Cached S3 presigned preview URLs. Fail-open on Redis errors. */
export const s3PreviewUrl = {
  async get(key: string, expiresIn: number): Promise<string | null> {
    try {
      const redis = await getDefaultRedisClient();
      return (await redis?.get(createCacheKey(key, expiresIn))) ?? null;
    } catch (error) {
      log('Failed to read presigned preview URL cache from Redis: %O', error);
      return null;
    }
  },

  async set(key: string, expiresIn: number, url: string, ttlSeconds: number): Promise<void> {
    try {
      const redis = await getDefaultRedisClient();
      await redis?.set(createCacheKey(key, expiresIn), url, { ex: ttlSeconds });
    } catch (error) {
      log('Failed to write presigned preview URL cache to Redis: %O', error);
    }
  },
};
