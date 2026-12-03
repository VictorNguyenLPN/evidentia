import { buildRuntimeKey } from '@/server/services/bot/platforms/utils';
import { redisService } from '@/server/services/redis';
import {
  BOT_RUNTIME_STATUSES,
  type BotRuntimeStatus,
  type BotRuntimeStatusSnapshot,
} from '@/types/botRuntimeStatus';

const BOT_RUNTIME_STATUS_KEY_PREFIX = 'bot:runtime-status';
const FALLBACK_STATUS_UPDATED_AT = 0;

export { BOT_RUNTIME_STATUSES };
export type { BotRuntimeStatus, BotRuntimeStatusSnapshot };

interface UpdateBotRuntimeStatusParams {
  applicationId: string;
  errorCode?: string;
  errorMessage?: string;
  platform: string;
  status: BotRuntimeStatus;
}

export interface BotRuntimeStatusRedisClient {
  del: (...keys: string[]) => Promise<unknown>;
  get: (key: string) => Promise<string | null>;
  set: (...args: any[]) => Promise<unknown>;
}

interface UpdateBotRuntimeStatusOptions {
  now?: number;
  redisClient?: BotRuntimeStatusRedisClient | null;
  ttlMs?: number;
}

function createFallbackStatus(platform: string, applicationId: string): BotRuntimeStatusSnapshot {
  return {
    applicationId,
    platform,
    status: BOT_RUNTIME_STATUSES.disconnected,
    updatedAt: FALLBACK_STATUS_UPDATED_AT,
  };
}

function extractErrorMessage(error: unknown): string | undefined {
  if (!error) return undefined;
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;

  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function getRuntimeStatusKey(platform: string, applicationId: string): string {
  return `${BOT_RUNTIME_STATUS_KEY_PREFIX}:${buildRuntimeKey(platform, applicationId)}`;
}

export function getRuntimeStatusErrorMessage(error: unknown): string | undefined {
  return extractErrorMessage(error);
}

export async function getBotRuntimeStatus(
  platform: string,
  applicationId: string,
  redisClient?: BotRuntimeStatusRedisClient | null,
): Promise<BotRuntimeStatusSnapshot> {
  const runtimeKey = buildRuntimeKey(platform, applicationId);
  const key = getRuntimeStatusKey(platform, applicationId);

  let raw: string | null;
  if (redisClient !== undefined) {
    if (!redisClient) return createFallbackStatus(platform, applicationId);
    raw = await redisClient.get(key);
  } else {
    raw = await redisService.botRuntimeStatus.getRaw(runtimeKey);
  }

  if (!raw) return createFallbackStatus(platform, applicationId);

  try {
    return JSON.parse(raw) as BotRuntimeStatusSnapshot;
  } catch {
    if (redisClient !== undefined) {
      await redisClient?.del(key);
    } else {
      await redisService.botRuntimeStatus.delete(runtimeKey);
    }
    return createFallbackStatus(platform, applicationId);
  }
}

export async function updateBotRuntimeStatus(
  params: UpdateBotRuntimeStatusParams,
  options: UpdateBotRuntimeStatusOptions = {},
): Promise<BotRuntimeStatusSnapshot> {
  const runtimeKey = buildRuntimeKey(params.platform, params.applicationId);
  const snapshot: BotRuntimeStatusSnapshot = {
    applicationId: params.applicationId,
    errorCode: params.errorCode,
    errorMessage: params.errorMessage,
    platform: params.platform,
    status: params.status,
    updatedAt: options.now ?? Date.now(),
  };

  const payload = JSON.stringify(snapshot);
  if (options.redisClient !== undefined) {
    if (!options.redisClient) return snapshot;

    const key = getRuntimeStatusKey(params.platform, params.applicationId);
    if (options.ttlMs && options.ttlMs > 0) {
      await options.redisClient.set(
        key,
        payload,
        'EX',
        Math.max(1, Math.ceil(options.ttlMs / 1000)),
      );
    } else {
      await options.redisClient.set(key, payload);
    }
    return snapshot;
  }

  await redisService.botRuntimeStatus.setRaw(runtimeKey, payload, options.ttlMs);
  return snapshot;
}
