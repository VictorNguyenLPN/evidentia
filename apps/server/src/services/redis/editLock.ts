import {
  acquireEditLock,
  type ActiveEditLock,
  canWriteWithEditLock,
  type EditLockResourceType,
  type EditLockResult,
  getActiveEditLock,
  getBlockingEditLockHolders,
  releaseEditLock,
} from '@/server/services/editLock/ops';

import { getRawRuntimeRedisClient } from './client';

/** Collaborative advisory edit locks stored under `editlock:{type}:{id}`. */
export const editLock = {
  acquire(
    userId: string,
    type: EditLockResourceType,
    id: string,
    ownerId?: string,
  ): Promise<EditLockResult> {
    return acquireEditLock(getRawRuntimeRedisClient(), userId, type, id, ownerId);
  },

  canWrite(
    userId: string,
    type: EditLockResourceType,
    id: string,
    ownerId?: string,
  ): Promise<boolean> {
    return canWriteWithEditLock(getRawRuntimeRedisClient(), userId, type, id, ownerId);
  },

  getActiveLock(type: EditLockResourceType, id: string): Promise<ActiveEditLock | undefined> {
    return getActiveEditLock(getRawRuntimeRedisClient(), type, id);
  },

  getBlockingHolders(
    userId: string,
    type: EditLockResourceType,
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    return getBlockingEditLockHolders(getRawRuntimeRedisClient(), userId, type, ids);
  },

  release(
    userId: string,
    type: EditLockResourceType,
    id: string,
    ownerId?: string,
  ): Promise<boolean> {
    return releaseEditLock(getRawRuntimeRedisClient(), userId, type, id, ownerId);
  },
};
