import { getRawRuntimeRedisClient } from './client';

const STATE_TTL_SECONDS = 600;
const KEY_PREFIX = 'messenger:slack-oauth-state:';

const stateKey = (state: string): string => `${KEY_PREFIX}${state}`;

/** Single-use OAuth state store for Slack messenger installation. */
export const messengerOAuth = {
  async saveSlackState(state: string, payload: unknown): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) throw new Error('Redis is required for messenger Slack OAuth state storage');

    await redis.set(stateKey(state), JSON.stringify(payload), 'EX', STATE_TTL_SECONDS);
  },

  async consumeSlackState<T>(state: string): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const key = stateKey(state);
    const raw = await redis.get(key);
    if (!raw) return null;

    await redis.del(key);

    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
};
