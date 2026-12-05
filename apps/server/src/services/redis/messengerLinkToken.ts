import { getRawRuntimeRedisClient } from './client';

const CONSUMED_MARKER_TTL_SECONDS = 24 * 60 * 60;

const tokenKey = (token: string): string => `messenger:link-token:${token}`;
const reuseKey = (platform: string, platformUserId: string): string =>
  `messenger:link-token-reuse:${platform}:${platformUserId}`;
const consumedKey = (token: string): string => `messenger:link-token-consumed:${token}`;

const linkCodeKey = (code: string): string => `messenger:link-code:${code.toUpperCase()}`;
const linkCodeReuseKey = (platform: string, userId: string): string =>
  `messenger:link-code-reuse:${platform}:${userId}`;
const linkCodePollKey = (pollId: string): string => `messenger:link-code-poll:${pollId}`;

const requireTokenRedis = () => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) throw new Error('Redis is required for messenger link token storage');
  return redis;
};

const requireCodeRedis = () => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) throw new Error('Redis is required for messenger link code storage');
  return redis;
};

/** One-shot messenger account-link tokens and web-initiated link codes. */
export const messengerLinkToken = {
  async findReusableToken(platform: string, platformUserId: string): Promise<string | null> {
    const redis = requireTokenRedis();
    const existing = await redis.get(reuseKey(platform, platformUserId));
    if (!existing) return null;

    const live = await redis.get(tokenKey(existing));
    return live ? existing : null;
  },

  async saveIssuedToken(params: {
    payload: unknown;
    platform: string;
    platformUserId: string;
    token: string;
    ttlSeconds: number;
  }): Promise<void> {
    const redis = requireTokenRedis();
    const { payload, platform, platformUserId, token, ttlSeconds } = params;
    await redis.set(tokenKey(token), JSON.stringify(payload), 'EX', ttlSeconds);
    await redis.set(reuseKey(platform, platformUserId), token, 'EX', ttlSeconds);
  },

  async peekToken<T>(token: string): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const raw = await redis.get(tokenKey(token));
    if (!raw) return null;

    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async consumeToken<T extends { platform: string; platformUserId: string; tenantId?: string }>(
    token: string,
  ): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const raw = await redis.get(tokenKey(token));
    if (!raw) return null;

    let payload: T;
    try {
      payload = JSON.parse(raw) as T;
    } catch {
      await redis.del(tokenKey(token));
      return null;
    }

    await redis.del(tokenKey(token));
    await redis.del(reuseKey(payload.platform, payload.platformUserId));

    const marker = {
      consumedAt: Date.now(),
      platform: payload.platform,
      tenantId: payload.tenantId,
    };
    await redis.set(consumedKey(token), JSON.stringify(marker), 'EX', CONSUMED_MARKER_TTL_SECONDS);

    return payload;
  },

  async peekConsumedMarker<T>(token: string): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const raw = await redis.get(consumedKey(token));
    if (!raw) return null;

    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async refreshReusableCode<T extends { pollId: string }>(params: {
    platform: string;
    update: (live: T) => T;
    userId: string;
  }): Promise<{ code: string; expiresAt: number; pollId: string } | null> {
    const redis = requireCodeRedis();
    const existing = await redis.get(linkCodeReuseKey(params.platform, params.userId));
    if (!existing) return null;

    const raw = await redis.get(linkCodeKey(existing));
    const ttl = raw ? await redis.ttl(linkCodeKey(existing)) : -2;
    if (!raw || ttl <= 0) return null;

    try {
      const live = JSON.parse(raw) as T;
      const updated = params.update(live);
      await redis.set(linkCodeKey(existing), JSON.stringify(updated), 'EX', ttl);
      return { code: existing, expiresAt: Date.now() + ttl * 1000, pollId: live.pollId };
    } catch {
      return null;
    }
  },

  async saveIssuedCode(params: {
    code: string;
    platform: string;
    pollId: string;
    pollRecord: unknown;
    ttlSeconds: number;
    userId: string;
    value: unknown;
  }): Promise<void> {
    const redis = requireCodeRedis();
    const { code, platform, pollId, pollRecord, ttlSeconds, userId, value } = params;
    const created = await redis.set(
      linkCodeKey(code),
      JSON.stringify(value),
      'EX',
      ttlSeconds,
      'NX',
    );
    if (created !== 'OK') throw new Error('Link code collision, retry');

    await redis.set(linkCodeReuseKey(platform, userId), code, 'EX', ttlSeconds);
    await redis.set(
      linkCodePollKey(pollId),
      JSON.stringify(pollRecord),
      'EX',
      ttlSeconds + CONSUMED_MARKER_TTL_SECONDS,
    );
  },

  async takeCode<T extends { platform: string; userId: string }>(
    code: string,
    expectedPlatform: string,
  ): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;

    const raw = await redis.getdel(linkCodeKey(code));
    if (!raw) return null;

    let payload: T;
    try {
      payload = JSON.parse(raw) as T;
    } catch {
      return null;
    }
    if (payload.platform !== expectedPlatform) return null;

    await redis.del(linkCodeReuseKey(payload.platform, payload.userId));
    return payload;
  },

  async settleCodePoll<T extends Record<string, unknown>>(
    pollId: string,
    update: (record: T) => T,
  ): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;

    const key = linkCodePollKey(pollId);
    const raw = await redis.get(key);
    if (!raw) return;

    try {
      const record = JSON.parse(raw) as T;
      await redis.set(key, JSON.stringify(update(record)), 'EX', CONSUMED_MARKER_TTL_SECONDS);
    } catch {
      // corrupt record — caller falls back to expired
    }
  },

  async readCodePollStatus<T extends { code: string; result: { status: string }; userId: string }>(
    pollId: string,
    userId: string,
  ): Promise<T['result'] | { status: 'expired' }> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return { status: 'expired' };

    const raw = await redis.get(linkCodePollKey(pollId));
    if (!raw) return { status: 'expired' };

    let record: T;
    try {
      record = JSON.parse(raw) as T;
    } catch {
      return { status: 'expired' };
    }
    if (record.userId !== userId) return { status: 'expired' };

    if (record.result.status === 'pending' && !(await redis.exists(linkCodeKey(record.code)))) {
      return { status: 'expired' };
    }
    return record.result;
  },

  async restoreCode(params: {
    code: string;
    payload: unknown;
    platform: string;
    remainingSeconds: number;
    userId: string;
  }): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis || params.remainingSeconds <= 0) return false;

    const restored = await redis.set(
      linkCodeKey(params.code),
      JSON.stringify(params.payload),
      'EX',
      params.remainingSeconds,
      'NX',
    );
    if (restored !== 'OK') return false;

    await redis.set(
      linkCodeReuseKey(params.platform, params.userId),
      params.code.toUpperCase(),
      'EX',
      params.remainingSeconds,
    );
    return true;
  },
};
