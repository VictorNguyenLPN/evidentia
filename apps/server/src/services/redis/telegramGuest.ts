import { getRawRuntimeRedisClient } from './client';

const buildKey = (sessionScope: string, threadId: string): string =>
  `bot:telegram-guest:${sessionScope}:${threadId}`;

/** Cross-process Telegram Guest Mode inline reply sessions. */
export const telegramGuest = {
  async save(
    sessionScope: string,
    threadId: string,
    stamped: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    try {
      await redis.set(buildKey(sessionScope, threadId), JSON.stringify(stamped), 'EX', ttlSeconds);
    } catch (error) {
      console.error(
        `[guestSession] failed to persist Telegram guest session to Redis (thread=${threadId}); the reply may be undeliverable from another process`,
        error,
      );
    }
  },

  async initializeIfAbsent(
    sessionScope: string,
    threadId: string,
    stamped: unknown,
    ttlSeconds: number,
  ): Promise<'created' | 'exists' | 'unavailable'> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return 'unavailable';

    try {
      const created = await redis.set(
        buildKey(sessionScope, threadId),
        JSON.stringify(stamped),
        'EX',
        ttlSeconds,
        'NX',
      );
      return created ? 'created' : 'exists';
    } catch (error) {
      console.error(
        `[guestSession] failed to initialize Telegram guest session in Redis (thread=${threadId}); using in-memory state`,
        error,
      );
      return 'unavailable';
    }
  },

  async read<T>(sessionScope: string, threadId: string): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    try {
      const raw = await redis.get(buildKey(sessionScope, threadId));
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (error) {
      console.error(
        `[guestSession] failed to read Telegram guest session from Redis (thread=${threadId}); falling back to in-memory state`,
        error,
      );
      return null;
    }
  },
};
