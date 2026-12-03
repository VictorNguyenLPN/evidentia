import debug from 'debug';

import { getJSONFromRedis, RedisKeyNamespace, RedisKeys } from '@/server/modules/Redis';

import { getLegacyPrefixedRedisClient } from './client';

const log = debug('lobe-server:redis:ai-generation');

const getClient = () => getLegacyPrefixedRedisClient(RedisKeyNamespace.AI_GENERATION);

const readJson = async <T>(key: string, label: string): Promise<T | null> => {
  try {
    const redis = await getClient();
    if (!redis) return null;

    return await getJSONFromRedis<T>(redis, key);
  } catch (error) {
    log('Failed to read %s from Redis: %O', label, error);
    return null;
  }
};

/** Cached AI-generated home brief and agent welcome data. */
export const aiGeneration = {
  getAgentWelcome<T>(agentId: string): Promise<T | null> {
    return readJson<T>(RedisKeys.aiGeneration.agentWelcome(agentId), `agent welcome ${agentId}`);
  },

  getHomeBrief<T>(userId: string): Promise<T | null> {
    return readJson<T>(RedisKeys.aiGeneration.homeBrief(userId), `home brief ${userId}`);
  },
};
