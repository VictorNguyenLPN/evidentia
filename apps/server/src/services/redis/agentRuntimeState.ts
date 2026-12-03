import { getRawRuntimeRedisClient } from './client';

const STATE_PREFIX = 'agent_runtime_state';
const TOOLSET_PREFIX = 'agent_runtime_toolset';
const STEPS_PREFIX = 'agent_runtime_steps';
const METADATA_PREFIX = 'agent_runtime_meta';
const INTERRUPT_PREFIX = 'agent_runtime_interrupt';
const QUEUED_MESSAGES_PREFIX = 'agent_runtime_queued_messages';
const INLINE_RESUME_PREFIX = 'agent_runtime_inline_resume';
const LOCK_PREFIX = 'agent_runtime_operation_lock';
const DEFAULT_TTL_SECONDS = 2 * 3600; // 2h

const REFRESH_OWNED_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('expire', KEYS[1], ARGV[2]) else return 0 end";

const CLEAR_OWNED_INLINE_RESUME_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[2]) else return 0 end";

const RELEASE_OWNED_LOCK_SCRIPT =
  "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

const CLAIM_OR_REENTER_LOCK_SCRIPT = `
if redis.call('set', KEYS[1], ARGV[1], 'EX', ARGV[2], 'NX') then return 1 end
if redis.call('get', KEYS[1]) == ARGV[1] then
  redis.call('expire', KEYS[1], ARGV[2])
  return 1
end
return 0`;

const stateKey = (operationId: string) => `${STATE_PREFIX}:${operationId}`;
const toolSetKey = (operationId: string) => `${TOOLSET_PREFIX}:${operationId}`;
const stepsKey = (operationId: string) => `${STEPS_PREFIX}:${operationId}`;
const metaKey = (operationId: string) => `${METADATA_PREFIX}:${operationId}`;
const interruptKey = (operationId: string) => `${INTERRUPT_PREFIX}:${operationId}`;
const queuedMessagesKey = (operationId: string) => `${QUEUED_MESSAGES_PREFIX}:${operationId}`;
const inlineResumeKey = (operationId: string) => `${INLINE_RESUME_PREFIX}:${operationId}`;
const lockKey = (operationId: string) => `${LOCK_PREFIX}:${operationId}`;

const requireClient = () => {
  const redis = getRawRuntimeRedisClient();
  if (!redis) {
    throw new Error('Redis is not available. Please configure REDIS_URL environment variable.');
  }
  return redis;
};

/**
 * Owns the persisted AgentRuntime operation state keys, metadata hashes,
 * step history lists, interrupt/queued flags, inline resume pointers, and step locks.
 */
export const agentRuntimeState = {
  ttlSeconds: DEFAULT_TTL_SECONDS,

  isAvailable(): boolean {
    return getRawRuntimeRedisClient() !== null;
  },

  async saveToolSet(operationId: string, json: string): Promise<void> {
    const redis = requireClient();
    await redis.setex(toolSetKey(operationId), DEFAULT_TTL_SECONDS, json);
  },

  async getToolSet(operationId: string): Promise<string | null> {
    const redis = requireClient();
    return redis.get(toolSetKey(operationId));
  },

  async saveStateAndMetadata(
    operationId: string,
    serializedState: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const redis = requireClient();
    const pipeline = redis.multi();
    pipeline.setex(stateKey(operationId), DEFAULT_TTL_SECONDS, serializedState);
    pipeline.expire(toolSetKey(operationId), DEFAULT_TTL_SECONDS);
    const meta = metaKey(operationId);
    pipeline.hmset(meta, metadata as any);
    pipeline.expire(meta, DEFAULT_TTL_SECONDS);
    await pipeline.exec();
  },

  async getState(operationId: string): Promise<string | null> {
    const redis = requireClient();
    return redis.get(stateKey(operationId));
  },

  async getStatus(operationId: string): Promise<string | null> {
    const redis = requireClient();
    return redis.hget(metaKey(operationId), 'status');
  },

  async markInterrupted(operationId: string): Promise<void> {
    const redis = requireClient();
    await redis.setex(interruptKey(operationId), DEFAULT_TTL_SECONDS, '1');
  },

  async isInterrupted(operationId: string): Promise<boolean> {
    const redis = requireClient();
    const exists = await redis.exists(interruptKey(operationId));
    return exists === 1;
  },

  async setQueuedMessages(operationId: string, pending: boolean): Promise<void> {
    const redis = requireClient();
    const key = queuedMessagesKey(operationId);
    if (pending) await redis.setex(key, DEFAULT_TTL_SECONDS, '1');
    else await redis.del(key);
  },

  async hasQueuedMessages(operationId: string): Promise<boolean> {
    const redis = requireClient();
    const exists = await redis.exists(queuedMessagesKey(operationId));
    return exists === 1;
  },

  async saveStepAndMetadata(
    operationId: string,
    serializedState: string,
    stepDataJson: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    const redis = requireClient();
    const pipeline = redis.multi();
    pipeline.setex(stateKey(operationId), DEFAULT_TTL_SECONDS, serializedState);
    pipeline.expire(toolSetKey(operationId), DEFAULT_TTL_SECONDS);

    const steps = stepsKey(operationId);
    pipeline.lpush(steps, stepDataJson);
    pipeline.ltrim(steps, 0, 199);
    pipeline.expire(steps, DEFAULT_TTL_SECONDS);

    const meta = metaKey(operationId);
    pipeline.hmset(meta, metadata as any);
    pipeline.expire(meta, DEFAULT_TTL_SECONDS);

    await pipeline.exec();
  },

  async getStepHistoryRaw(operationId: string, limit: number): Promise<string[]> {
    const redis = requireClient();
    return redis.lrange(stepsKey(operationId), 0, limit - 1);
  },

  async getMetadataHash(operationId: string): Promise<Record<string, string>> {
    const redis = requireClient();
    return redis.hgetall(metaKey(operationId));
  },

  async saveMetadataHash(operationId: string, redisData: Record<string, string>): Promise<void> {
    const redis = requireClient();
    const meta = metaKey(operationId);
    await redis.hmset(meta, redisData);
    await redis.expire(meta, DEFAULT_TTL_SECONDS);
  },

  async deleteOperationKeys(operationId: string): Promise<void> {
    const redis = requireClient();
    await redis.del(
      stateKey(operationId),
      toolSetKey(operationId),
      stepsKey(operationId),
      metaKey(operationId),
      interruptKey(operationId),
      queuedMessagesKey(operationId),
      inlineResumeKey(operationId),
    );
  },

  async listActiveOperationIds(): Promise<string[]> {
    const redis = requireClient();
    const keys = await redis.keys(`${STATE_PREFIX}:*`);
    return keys.map((key) => key.replace(`${STATE_PREFIX}:`, ''));
  },

  async saveInlineResume(operationId: string, serialized: string): Promise<void> {
    const redis = requireClient();
    await redis.setex(inlineResumeKey(operationId), DEFAULT_TTL_SECONDS, serialized);
  },

  async loadInlineResume(operationId: string): Promise<string | null> {
    const redis = requireClient();
    return redis.get(inlineResumeKey(operationId));
  },

  async clearInlineResume(operationId: string, ownerId: string): Promise<void> {
    const redis = requireClient();
    await redis.eval(
      CLEAR_OWNED_INLINE_RESUME_SCRIPT,
      2,
      lockKey(operationId),
      inlineResumeKey(operationId),
      ownerId,
    );
  },

  async tryClaimStepLock(
    operationId: string,
    ttlSeconds: number,
    ownerId: string,
  ): Promise<boolean> {
    const redis = requireClient();
    const result = await redis.eval(
      CLAIM_OR_REENTER_LOCK_SCRIPT,
      1,
      lockKey(operationId),
      ownerId,
      ttlSeconds.toString(),
    );
    return result === 1;
  },

  async refreshStepLock(
    operationId: string,
    ttlSeconds: number,
    ownerId?: string,
  ): Promise<boolean> {
    const redis = requireClient();
    const key = lockKey(operationId);
    if (!ownerId) {
      return (await redis.expire(key, ttlSeconds)) === 1;
    }

    const result = await redis.eval(
      REFRESH_OWNED_LOCK_SCRIPT,
      1,
      key,
      ownerId,
      ttlSeconds.toString(),
    );
    return result === 1;
  },

  async releaseStepLock(operationId: string, ownerId?: string): Promise<void> {
    const redis = requireClient();
    const key = lockKey(operationId);
    if (!ownerId) {
      await redis.del(key);
      return;
    }

    await redis.eval(RELEASE_OWNED_LOCK_SCRIPT, 1, key, ownerId);
  },

  async quit(): Promise<void> {
    const redis = requireClient();
    await redis.quit();
  },
};
