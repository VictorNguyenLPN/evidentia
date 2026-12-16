import { and, inArray, isNull, lt, or } from 'drizzle-orm';

import { adminOperations } from '@/database/schemas';
import type { LobeChatDatabase } from '@/database/types';
import { fileEnv } from '@/envs/file';
import { FileS3 } from '@/server/modules/S3';
import { getManagedProviderCatalog } from '@/server/services/managedAi';
import { checkRedisConnection } from '@/server/services/redis/checkConnection';

const checkStorage = async () => {
  if (!fileEnv.S3_ENDPOINT) return null;
  try {
    await new FileS3().checkBucket(AbortSignal.timeout(2500));
    return true;
  } catch {
    return false;
  }
};

export const readAdminHealth = async (db: LobeChatDatabase) => {
  const [redis, storage, providers, overdue] = await Promise.allSettled([
    checkRedisConnection(),
    checkStorage(),
    getManagedProviderCatalog(db),
    db.$count(
      adminOperations,
      and(
        inArray(adminOperations.state, ['queued', 'running', 'pausing']),
        lt(adminOperations.updatedAt, new Date(Date.now() - 120_000)),
        or(isNull(adminOperations.leaseUntil), lt(adminOperations.leaseUntil, new Date())),
      ),
    ),
  ]);
  return {
    checkedAt: new Date().toISOString(),
    overdueOperations: overdue.status === 'fulfilled' ? overdue.value : null,
    providersWithModels:
      providers.status === 'fulfilled'
        ? new Set(providers.value.models.map(({ providerId }) => providerId)).size
        : null,
    redis: redis.status === 'fulfilled' ? redis.value : false,
    storage: storage.status === 'fulfilled' ? storage.value : false,
  };
};
