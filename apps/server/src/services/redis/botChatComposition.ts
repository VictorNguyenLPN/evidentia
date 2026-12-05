import debug from 'debug';

import { getRawRuntimeRedisClient } from './client';

const log = debug('lobe-server:redis:bot-chat-composition');

export type ChatCompositionScope = 'discord' | 'feishu';

const buildKey = (scope: ChatCompositionScope, applicationId: string, targetId: string): string =>
  scope === 'discord'
    ? `bot:discord-thread-solo:${applicationId}:${targetId}`
    : `bot:feishu-chat-solo:${applicationId}:${targetId}`;

/** Cached 1:1 bot chat/thread verdicts shared across callback processes. */
export const botChatComposition = {
  /** Returns `{ available: false }` when Redis is unavailable so callers may use local memory. */
  async readSoloVerdict(
    scope: ChatCompositionScope,
    applicationId: string,
    targetId: string,
  ): Promise<{ available: boolean; solo?: boolean }> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return { available: false };

    try {
      const cached = await redis.get(buildKey(scope, applicationId, targetId));
      if (cached === '1') return { available: true, solo: true };
      if (cached === '0') return { available: true, solo: false };
      return { available: true };
    } catch (error) {
      log('readSoloVerdict(%s) failed: %O', scope, error);
      return { available: true };
    }
  },

  /** Returns `false` when Redis is unavailable so callers may write local memory. */
  async writeSoloVerdict(
    scope: ChatCompositionScope,
    applicationId: string,
    targetId: string,
    solo: boolean,
    ttlSeconds: number,
  ): Promise<boolean> {
    const redis = getRawRuntimeRedisClient();
    if (!redis) return false;

    try {
      await redis.set(buildKey(scope, applicationId, targetId), solo ? '1' : '0', 'EX', ttlSeconds);
    } catch (error) {
      log('writeSoloVerdict(%s) failed: %O', scope, error);
    }
    return true;
  },
};
