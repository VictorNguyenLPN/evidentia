import { redisService } from '@/server/services/redis';

export type HashPayload = Record<string, string>;

export const readHash = async (key: string): Promise<HashPayload | undefined> => {
  return redisService.agentSignalStore.readHash(key);
};

export const writeHash = async (
  key: string,
  data: HashPayload,
  ttlSeconds: number,
): Promise<void> => {
  await redisService.agentSignalStore.writeHash(key, data, ttlSeconds);
};

export const trySetNx = async (key: string, ttlSeconds: number): Promise<boolean> => {
  return redisService.agentSignalStore.trySetNx(key, ttlSeconds);
};

export const parseJsonField = <T>(value?: string): T | undefined => {
  if (!value) return undefined;

  return JSON.parse(value) as T;
};
