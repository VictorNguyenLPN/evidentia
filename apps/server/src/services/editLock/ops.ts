import debug from 'debug';

const log = debug('lobe-server:edit-lock');

/** Lease lifetime in seconds; clients heartbeat well within this to keep it alive. */
export const EDIT_LOCK_TTL_SECONDS = 30;

/** Editable resource families that can take a collaborative edit lock. */
export type EditLockResourceType = 'agent' | 'chatGroup' | 'document' | 'task';

export interface EditLockResult {
  /** Lease expiry of the active lock, if the caller now holds it. */
  expiresAt: Date | null;
  /** The user id currently holding the lock, or null when unlocked. */
  holderId: string | null;
  /** True when another user holds the lock (caller is locked out). */
  lockedByOther: boolean;
  /** The edit-session id currently holding the lock, or null for legacy/unlocked. */
  ownerId: string | null;
}

export interface ActiveEditLock {
  expiresAt: Date | null;
  ownerId: string | null;
  userId: string;
}

export interface EditLockRedisClient {
  eval: (script: string, numkeys: number, ...args: (string | number)[]) => Promise<unknown>;
  get: (key: string) => Promise<string | null>;
  mget: (keys: string[]) => Promise<(string | null)[]>;
  set: {
    (key: string, value: string, secondsToken: 'EX', seconds: number): Promise<unknown>;
    (key: string, value: string, secondsToken: 'EX', seconds: number, nx: 'NX'): Promise<unknown>;
  };
}

const UNLOCKED: EditLockResult = {
  expiresAt: null,
  holderId: null,
  lockedByOther: false,
  ownerId: null,
};

const lockKey = (type: EditLockResourceType, id: string) => `editlock:${type}:${id}`;

// Release only if the caller still holds the lock (compare-and-delete), so a
// stale releaser can't drop a lease another member has since taken over. The
// ownerId is broadcast on lock.changed, so it can't be used as a capability on
// its own — we also bind to the caller's userId (ARGV[2]) so a stranger who
// learned the ownerId from a broadcast cannot release another member's lock.
const RELEASE_SCRIPT = `
local raw = redis.call('get', KEYS[1])
if not raw then
  return 0
end
if raw == ARGV[2] then
  return redis.call('del', KEYS[1])
end
local ok, decoded = pcall(cjson.decode, raw)
if ok and decoded["userId"] == ARGV[2] and decoded["ownerId"] == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0
`;

const parseStoredLock = (raw: string): ActiveEditLock => {
  try {
    const parsed = JSON.parse(raw) as {
      expiresAt?: unknown;
      ownerId?: unknown;
      userId?: unknown;
    };
    if (typeof parsed.userId === 'string') {
      const expiresAt = typeof parsed.expiresAt === 'string' ? new Date(parsed.expiresAt) : null;

      return {
        expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
        ownerId: typeof parsed.ownerId === 'string' ? parsed.ownerId : null,
        userId: parsed.userId,
      };
    }
  } catch {
    // Existing deployments may still have raw user-id values in Redis. Treat
    // them as legacy locks so rolling deploys do not temporarily unlock pages.
  }

  return { expiresAt: null, ownerId: null, userId: raw };
};

const heldLockResult = (userId: string, ownerId: string): EditLockResult => ({
  expiresAt: new Date(Date.now() + EDIT_LOCK_TTL_SECONDS * 1000),
  holderId: userId,
  lockedByOther: false,
  ownerId,
});

const serializeLock = (userId: string, ownerId: string): string =>
  JSON.stringify({
    expiresAt: new Date(Date.now() + EDIT_LOCK_TTL_SECONDS * 1000).toISOString(),
    ownerId,
    userId,
  });

export const acquireEditLock = async (
  redis: EditLockRedisClient | null,
  userId: string,
  type: EditLockResourceType,
  id: string,
  ownerId = userId,
): Promise<EditLockResult> => {
  if (!redis) return UNLOCKED;
  const key = lockKey(type, id);

  try {
    const nextLock = serializeLock(userId, ownerId);
    const claimed = await redis.set(key, nextLock, 'EX', EDIT_LOCK_TTL_SECONDS, 'NX');
    if (claimed) return heldLockResult(userId, ownerId);

    const raw = await redis.get(key);
    if (raw) {
      const holder = parseStoredLock(raw);
      if (holder.userId === userId) {
        await redis.set(key, nextLock, 'EX', EDIT_LOCK_TTL_SECONDS);
        return heldLockResult(userId, ownerId);
      }

      return {
        expiresAt: holder.expiresAt,
        holderId: holder.userId,
        lockedByOther: true,
        ownerId: holder.ownerId,
      };
    }

    const reclaimed = await redis.set(key, nextLock, 'EX', EDIT_LOCK_TTL_SECONDS, 'NX');
    return reclaimed ? heldLockResult(userId, ownerId) : UNLOCKED;
  } catch (error) {
    log('acquire failed for %s:%s %O', type, id, error);
    return UNLOCKED;
  }
};

export const getActiveEditLock = async (
  redis: EditLockRedisClient | null,
  type: EditLockResourceType,
  id: string,
): Promise<ActiveEditLock | undefined> => {
  if (!redis) return undefined;
  try {
    const holder = await redis.get(lockKey(type, id));
    return holder ? parseStoredLock(holder) : undefined;
  } catch (error) {
    log('getActiveHolder failed for %s:%s %O', type, id, error);
    return undefined;
  }
};

export const getBlockingEditLockHolders = async (
  redis: EditLockRedisClient | null,
  userId: string,
  type: EditLockResourceType,
  ids: readonly string[],
): Promise<Map<string, string>> => {
  const blocking = new Map<string, string>();
  if (!redis || ids.length === 0) return blocking;
  let raws: (string | null)[];
  try {
    raws = await redis.mget(ids.map((id) => lockKey(type, id)));
  } catch (error) {
    log('getBlockingHolders failed for %s (%d ids) %O', type, ids.length, error);
    return blocking;
  }
  ids.forEach((id, index) => {
    const raw = raws[index];
    if (!raw) return;
    const holder = parseStoredLock(raw);
    if (holder.userId !== userId) blocking.set(id, holder.userId);
  });
  return blocking;
};

export const canWriteWithEditLock = async (
  redis: EditLockRedisClient | null,
  userId: string,
  type: EditLockResourceType,
  id: string,
  ownerId?: string,
): Promise<boolean> => {
  if (!redis) return true;
  try {
    const raw = await redis.get(lockKey(type, id));
    if (!raw) return !ownerId;

    const holder = parseStoredLock(raw);
    if (holder.userId !== userId) return false;
    if (holder.ownerId) return holder.ownerId === ownerId;

    return true;
  } catch (error) {
    log('canWrite failed for %s:%s %O', type, id, error);
    return true;
  }
};

export const releaseEditLock = async (
  redis: EditLockRedisClient | null,
  userId: string,
  type: EditLockResourceType,
  id: string,
  ownerId = userId,
): Promise<boolean> => {
  if (!redis) return false;
  try {
    const deleted = await redis.eval(RELEASE_SCRIPT, 1, lockKey(type, id), ownerId, userId);
    return deleted === 1;
  } catch (error) {
    log('release failed for %s:%s %O', type, id, error);
    return false;
  }
};
