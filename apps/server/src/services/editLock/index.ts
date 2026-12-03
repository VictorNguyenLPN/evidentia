import { redisService } from '@/server/services/redis';

import {
  acquireEditLock,
  type ActiveEditLock,
  canWriteWithEditLock,
  EDIT_LOCK_TTL_SECONDS,
  type EditLockRedisClient,
  type EditLockResourceType,
  type EditLockResult,
  getActiveEditLock,
  getBlockingEditLockHolders,
  releaseEditLock,
} from './ops';

export {
  type ActiveEditLock,
  EDIT_LOCK_TTL_SECONDS,
  type EditLockRedisClient,
  type EditLockResourceType,
  type EditLockResult,
};

/**
 * Redis-backed collaborative edit lock, keyed by (resourceType, resourceId).
 *
 * Intentionally a thin, table-agnostic lease: there is no DB schema, so it
 * applies uniformly to any editable resource (documents, briefs, …) and can be
 * removed wholesale once real-time co-editing lands — the keys simply expire.
 *
 * The lock is advisory: when Redis is unavailable every method degrades to
 * "unlocked" so the lock infrastructure can never block editing or saving.
 */
export class EditLockService {
  private readonly userId: string;
  private readonly explicitRedis: EditLockRedisClient | null | undefined;

  constructor(userId: string, redis?: EditLockRedisClient | null) {
    this.userId = userId;
    this.explicitRedis = redis;
  }

  /**
   * Acquire the lock when it is free (or already mine), refreshing the lease;
   * otherwise report whoever currently holds it. Doubles as the heartbeat.
   */
  acquire(type: EditLockResourceType, id: string, ownerId = this.userId): Promise<EditLockResult> {
    if (this.explicitRedis !== undefined) {
      return acquireEditLock(this.explicitRedis, this.userId, type, id, ownerId);
    }

    return redisService.editLock.acquire(this.userId, type, id, ownerId);
  }

  /** Current holder of the lock, or undefined when unlocked / Redis is down. */
  async getActiveHolder(type: EditLockResourceType, id: string): Promise<string | undefined> {
    return (await this.getActiveLock(type, id))?.userId;
  }

  /** Current lock payload, or undefined when unlocked / Redis is down. */
  getActiveLock(type: EditLockResourceType, id: string): Promise<ActiveEditLock | undefined> {
    if (this.explicitRedis !== undefined) {
      return getActiveEditLock(this.explicitRedis, type, id);
    }

    return redisService.editLock.getActiveLock(type, id);
  }

  /**
   * The holder when someone *other* than the caller holds the lock, else null.
   * Used by write guards; returns null when Redis is down (fail-open).
   */
  async getBlockingHolder(
    type: EditLockResourceType,
    id: string,
    ownerId?: string,
  ): Promise<string | null> {
    const holder = await this.getActiveLock(type, id);
    if (!holder) return null;
    if (holder.userId !== this.userId) return holder.userId;
    if (!ownerId) return null;
    if (holder.ownerId && holder.ownerId !== ownerId) return holder.userId;

    return null;
  }

  /**
   * `getBlockingHolder` (without an owner id) for many resources in one MGET,
   * so a batch write costs one Redis round trip instead of one per resource.
   * Same fail-open rule: a Redis error reports every resource as unlocked.
   */
  getBlockingHolders(
    type: EditLockResourceType,
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    if (this.explicitRedis !== undefined) {
      return getBlockingEditLockHolders(this.explicitRedis, this.userId, type, ids);
    }

    return redisService.editLock.getBlockingHolders(this.userId, type, ids);
  }

  /**
   * Validate a content write against the current lease. When a caller provides
   * an owner id, the active Redis lock must still belong to that owner; otherwise
   * a stale tab whose lease expired could save over a newer editor. Without an
   * owner id, this preserves the advisory-lock behavior: writes are allowed only
   * when no modern owner-scoped lock is active (legacy same-user locks remain
   * compatible during rolling deploys).
   */
  canWrite(type: EditLockResourceType, id: string, ownerId?: string): Promise<boolean> {
    if (this.explicitRedis !== undefined) {
      return canWriteWithEditLock(this.explicitRedis, this.userId, type, id, ownerId);
    }

    return redisService.editLock.canWrite(this.userId, type, id, ownerId);
  }

  /**
   * Release the lock, but only if the caller still holds it (compare-and-delete).
   * Returns true only when the caller's lock was actually deleted — false when
   * the lease had already expired or another member has since taken it over, so
   * callers can avoid broadcasting a bogus "unlocked" event.
   */
  release(type: EditLockResourceType, id: string, ownerId = this.userId): Promise<boolean> {
    if (this.explicitRedis !== undefined) {
      return releaseEditLock(this.explicitRedis, this.userId, type, id, ownerId);
    }

    return redisService.editLock.release(this.userId, type, id, ownerId);
  }
}
