import { randomUUID } from 'node:crypto';

import { getRawRuntimeRedisClient } from './client';

const SESSION_PREFIX = 'messenger:wechat-qr-session:';
const LOCK_PREFIX = 'messenger:wechat-qr-finalize:';

const sessionKey = (sessionId: string): string => `${SESSION_PREFIX}${sessionId}`;
const lockKey = (sessionId: string): string => `${LOCK_PREFIX}${sessionId}`;

const requireRedis = () => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) throw new Error('Redis is required for WeChat QR session storage');
  return redis;
};

/** Temporary QR login sessions and finalize ownership locks for WeChat linking. */
export const wechatQrSession = {
  async saveSession(sessionId: string, value: unknown, ttlSeconds: number): Promise<void> {
    const redis = requireRedis();
    await redis.set(sessionKey(sessionId), JSON.stringify(value), 'EX', ttlSeconds);
  },

  async peekSession<T>(sessionId: string, isValid: (payload: T) => boolean): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const raw = await redis.get(sessionKey(sessionId));
    if (!raw) return null;

    try {
      const payload = JSON.parse(raw) as T;
      if (!isValid(payload)) return null;
      return payload;
    } catch {
      await redis.del(sessionKey(sessionId));
      return null;
    }
  },

  async acquireFinalizeLock(sessionId: string, ttlSeconds: number): Promise<string | null> {
    const redis = requireRedis();
    const token = randomUUID().replaceAll('-', '');
    const acquired = await redis.set(lockKey(sessionId), token, 'EX', ttlSeconds, 'NX');
    return acquired === 'OK' ? token : null;
  },

  async releaseFinalizeLock(sessionId: string, token: string): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    await redis.eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      1,
      lockKey(sessionId),
      token,
    );
  },

  async consumeSession(sessionId: string): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    await redis.del(sessionKey(sessionId), lockKey(sessionId));
  },
};
