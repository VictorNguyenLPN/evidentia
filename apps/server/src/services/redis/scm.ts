import { getRawRuntimeRedisClient } from './client';

const STATE_TTL_SECONDS = 600;
const KEY_PREFIX = 'scm:install-state:';
const CLAIM_TTL_SECONDS = 600;
const CLAIM_PREFIX = 'scm:install-claim:';
const DELIVERY_PRUNE_KEY = 'scm:delivery-prune';
const DELIVERY_PRUNE_TTL_SECONDS = 86_400;

const stateKey = (state: string): string => `${KEY_PREFIX}${state}`;
const claimKey = (claim: string): string => `${CLAIM_PREFIX}${claim}`;

const consumeJson = async <T>(key: string): Promise<T | null> => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) return null;

  const raw = await redis.get(key);
  if (!raw) return null;

  await redis.del(key);

  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
};

/** SCM OAuth redirect states, install claims, webhook prune and wake debounces. */
export const scm = {
  async saveInstallState(state: string, payload: unknown): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) throw new Error('Redis is required for SCM install state storage');

    await redis.set(stateKey(state), JSON.stringify(payload), 'EX', STATE_TTL_SECONDS);
  },

  consumeInstallState<T>(state: string): Promise<T | null> {
    return consumeJson<T>(stateKey(state));
  },

  async saveInstallClaim(claim: string, payload: unknown): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return false;

    await redis.set(claimKey(claim), JSON.stringify(payload), 'EX', CLAIM_TTL_SECONDS);
    return true;
  },

  consumeInstallClaim<T>(claim: string): Promise<T | null> {
    return consumeJson<T>(claimKey(claim));
  },

  /** Debounces repeated change-request wakes; without Redis every claim succeeds. */
  async claimWakeDebounce(changeRequestId: string, ttlSeconds: number): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return true;

    const claimed = await redis.set(`scm:wake:${changeRequestId}`, '1', 'EX', ttlSeconds, 'NX');
    return claimed === 'OK';
  },

  /** Limits GitHub webhook ledger pruning to once a day; without Redis skips pruning. */
  async claimDeliveryPrune(): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return false;

    return (
      (await redis.set(DELIVERY_PRUNE_KEY, '1', 'EX', DELIVERY_PRUNE_TTL_SECONDS, 'NX')) === 'OK'
    );
  },
};
