import debug from 'debug';

import { getRawRuntimeRedisClient } from './client';

const log = debug('lobe-server:redis:bot-reaction');

const buildReactionKey = (platform: string, applicationId: string, userMessageId: string): string =>
  `bot:reaction:${platform}:${applicationId}:${userMessageId}`;

const buildFeishuKey = (platform: string, applicationId: string, messageId: string): string =>
  `bot:feishu-reaction-id:${platform}:${applicationId}:${messageId}`;

const parseIds = (raw: string | null): string[] => {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    // not JSON — legacy single id
  }
  return [raw];
};

/** Step-aware bot reaction state and Feishu reaction-id tracking. */
export const botReaction = {
  async saveReaction(
    platform: string,
    applicationId: string,
    userMessageId: string,
    state: unknown,
    ttlSeconds: number,
  ): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    try {
      await redis.set(
        buildReactionKey(platform, applicationId, userMessageId),
        JSON.stringify(state),
        'EX',
        ttlSeconds,
      );
    } catch (error) {
      log('saveReaction failed: %O', error);
    }
  },

  async getReaction<T>(
    platform: string,
    applicationId: string,
    userMessageId: string,
  ): Promise<T | null> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return null;
    try {
      const raw = await redis.get(buildReactionKey(platform, applicationId, userMessageId));
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (error) {
      log('getReaction failed: %O', error);
      return null;
    }
  },

  async clearReaction(
    platform: string,
    applicationId: string,
    userMessageId: string,
  ): Promise<void> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return;
    try {
      await redis.del(buildReactionKey(platform, applicationId, userMessageId));
    } catch (error) {
      log('clearReaction failed: %O', error);
    }
  },

  /** Returns `undefined` when Redis is unavailable so caller uses in-process cache. */
  async readFeishuIds(
    platform: string,
    applicationId: string,
    messageId: string,
  ): Promise<string[] | undefined> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return undefined;
    try {
      return parseIds(await redis.get(buildFeishuKey(platform, applicationId, messageId)));
    } catch (error) {
      log('readFeishuIds failed: %O', error);
      return [];
    }
  },

  /** Returns `false` when Redis is unavailable so caller uses in-process cache. */
  async writeFeishuIds(
    platform: string,
    applicationId: string,
    messageId: string,
    ids: string[],
    ttlSeconds: number,
  ): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return false;
    try {
      await redis.set(
        buildFeishuKey(platform, applicationId, messageId),
        JSON.stringify(ids),
        'EX',
        ttlSeconds,
      );
    } catch (error) {
      log('writeFeishuIds failed: %O', error);
    }
    return true;
  },

  /** Returns `false` when Redis is unavailable so caller deletes from in-process cache. */
  async deleteFeishuIds(
    platform: string,
    applicationId: string,
    messageId: string,
  ): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return false;
    try {
      await redis.del(buildFeishuKey(platform, applicationId, messageId));
    } catch (error) {
      log('deleteFeishuIds failed: %O', error);
    }
    return true;
  },
};
