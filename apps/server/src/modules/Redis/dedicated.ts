import Redis from 'ioredis';

import { isRedisEnabled } from './manager';
import { type RedisConfig } from './types';

const DEDICATED_CONNECT_TIMEOUT_MS = 10_000;
const DEDICATED_COMMAND_TIMEOUT_MS = 10_000;

/**
 * Opens an unprefixed, unshared `ioredis` connection for transport paths that
 * cannot share the main client (Pub/Sub subscribers or blocking commands).
 */
export const createDedicatedIoRedisClient = (config: RedisConfig): Redis | null => {
  if (!isRedisEnabled(config)) return null;

  return new Redis(config.url, {
    commandTimeout: config.commandTimeoutMs ?? DEDICATED_COMMAND_TIMEOUT_MS,
    connectTimeout: config.connectTimeoutMs ?? DEDICATED_CONNECT_TIMEOUT_MS,
    db: config.database,
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    password: config.password,
    tls: config.tls ? {} : undefined,
    username: config.username,
  });
};
