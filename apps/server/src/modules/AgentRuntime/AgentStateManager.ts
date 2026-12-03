import {
  type AgentEvent,
  type AgentRuntimeContext,
  type AgentState,
  getLlmCallCount,
  normalizeAgentState,
} from '@lobechat/agent-runtime';
import debug from 'debug';

import { getServerFeatureFlagsStateFromRuntimeConfig } from '@/server/featureFlags';
import { redisService } from '@/server/services/redis';

import { hasNonPersistedMessage } from './messagePersistence';
import { restoreSlimState, slimStateForPersist } from './slimAgentState';

const log = debug('lobe-server:agent-runtime:agent-state-manager');

/**
 * Process-local cache of each operation's serialized tool set, keyed by
 * operationId.
 *
 * The tool set is the heaviest thing on an AgentState (manifest schemas + tool
 * definitions, ~300–400 KB) and is immutable for the life of the operation —
 * nothing ever reassigns `state.operationToolSet` after creation. So rather
 * than re-serialize it into the state blob at every step (and re-download it at
 * every step entry), it lives in its own Redis key written once per process,
 * and this cache lets the inline step loop — which runs many steps in one
 * process under one lock — attach it on load without a second Redis round-trip.
 *
 * Bounded + TTL'd: the value is always re-fetchable from Redis, so eviction
 * only costs a re-read. The cached string is exactly what a normal blob parse
 * would have produced, so `JSON.parse(json)` on load yields the same fresh,
 * independent object the old inline path handed each reader.
 */
const TOOLSET_CACHE_MAX = 64;
const toolSetJsonCache = new Map<string, { expiresAt: number; json: string }>();

const readToolSetCache = (operationId: string): string | undefined => {
  const hit = toolSetJsonCache.get(operationId);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    toolSetJsonCache.delete(operationId);
    return undefined;
  }
  // Touch for LRU recency.
  toolSetJsonCache.delete(operationId);
  toolSetJsonCache.set(operationId, hit);
  return hit.json;
};

const writeToolSetCache = (operationId: string, json: string, ttlSeconds: number): void => {
  toolSetJsonCache.delete(operationId);
  toolSetJsonCache.set(operationId, { expiresAt: Date.now() + ttlSeconds * 1000, json });
  while (toolSetJsonCache.size > TOOLSET_CACHE_MAX) {
    const oldest = toolSetJsonCache.keys().next().value;
    if (oldest === undefined) break;
    toolSetJsonCache.delete(oldest);
  }
};

/**
 * Whether a persisted blob may leave out the copies `slimStateForPersist`
 * drops (see `slimAgentState.ts`): runtime flag `agent_runtime_slim_state`,
 * overridden by `AGENT_RUNTIME_SLIM_STATE` (`0` kill switch, `1` force on).
 * The load path restores them unconditionally, so flipping it either way is
 * safe for operations in flight.
 *
 * The flag is resolved per operation owner and cached here for a few seconds
 * on top of the runtime-config provider's own snapshot cache, so a publish
 * still lands within seconds without a redeploy and a save pays no per-owner
 * lookup. If resolution fails, the blob is not slimmed rather than failing the
 * save.
 */
const SLIM_FLAG_CACHE_TTL_MS = 5000;
const SLIM_FLAG_CACHE_MAX = 1024;

const envOverride = (name: string): boolean | undefined => {
  const value = process.env[name];
  if (value === '0') return false;
  if (value === '1') return true;
  return undefined;
};

/**
 * Resolved values, keyed by owner ('' for the global value).
 *
 * `getMergedFeatureFlags` always reads the per-user override record when it is
 * given a user id, and that provider does not cache a missing record
 * (`cacheNullSnapshots: false`). Resolving with the owner on every save would
 * therefore put a Redis GET on the per-step write path for every operation
 * whose owner has no override. This cache bounds the lookup to once per owner
 * per TTL.
 */
const slimFlagCache = new Map<string, { expiresAt: number; value: boolean }>();

/** Clear the slim-state flag resolution cache (for testing). */
export const resetSlimAgentStateCache = () => {
  slimFlagCache.clear();
};

const resolveSlimFlag = async (userId?: string): Promise<boolean> => {
  // Owners without a user id all resolve the global value, so they share a key.
  const cacheKey = userId ?? '';
  const cached = slimFlagCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > Date.now()) return cached.value;
    slimFlagCache.delete(cacheKey);
  }

  try {
    const flags = await getServerFeatureFlagsStateFromRuntimeConfig(userId);
    const value = flags.enableSlimAgentState === true;

    // Evict the oldest entry instead of growing with the number of owners.
    if (slimFlagCache.size >= SLIM_FLAG_CACHE_MAX) {
      const oldestKey = slimFlagCache.keys().next().value;
      if (oldestKey !== undefined) slimFlagCache.delete(oldestKey);
    }
    slimFlagCache.set(cacheKey, { expiresAt: Date.now() + SLIM_FLAG_CACHE_TTL_MS, value });

    return value;
  } catch (error) {
    // Deliberately not cached: a transient read failure must not pin the flag
    // off for a whole TTL.
    log('Failed to resolve agent state slim flag, keeping copies inline: %O', error);
    return false;
  }
};

const resolveSlim = async (userId?: string): Promise<boolean> =>
  envOverride('AGENT_RUNTIME_SLIM_STATE') ?? (await resolveSlimFlag(userId));

export interface StepResult {
  events?: AgentEvent[];
  executionTime: number;
  newState: AgentState;
  nextContext?: AgentRuntimeContext;
  stepIndex: number;
}

export interface AgentOperationMetadata {
  /**
   * The client that started this operation handles `member_runtime_end`. Only
   * then does the Gateway stream notifier rename a mirrored group member's
   * terminal on this operation's channel; a client released before the rename
   * still gets the verbatim `agent_runtime_end` it retires member columns on.
   */
  acceptsMemberRuntimeEnd?: boolean;
  agentConfig?: any;
  createdAt: string;
  lastActiveAt: string;
  /**
   * When set, the Gateway stream notifier mirrors this operation's stream events
   * onto the named operation's Gateway channel as well (single-connection
   * multiplexing). Used so a broadcast member's streaming events also flow down
   * the supervisor's existing WebSocket — the supervisor's own operationId —
   * instead of stranding on a member channel nobody subscribes to.
   */
  mirrorToOperationId?: string;
  modelRuntimeConfig?: any;
  status: AgentState['status'];
  /**
   * Gateway WS channel owner when it differs from the executing user. For
   * shared-agent visitor runs the operation EXECUTES as the creator
   * (`userId`), but only the visitor may subscribe to its stream — the
   * gateway registers the channel under this id and rejects other subs.
   */
  streamOwnerUserId?: string;
  totalCost: number;
  totalSteps: number;
  userId?: string;
  /**
   * Workspace the operation runs in (null/undefined = personal). Persisted so
   * queue workers (e.g. QStash `runStep`) can reconstruct a workspace-scoped
   * runtime; without it the runtime is personal-scoped and message/topic
   * lookups miss workspace-scoped rows.
   */
  workspaceId?: string;
}

export class AgentStateManager {
  constructor() {
    if (!redisService.agentRuntimeState.isAvailable()) {
      throw new Error('Redis is not available. Please configure REDIS_URL environment variable.');
    }
  }

  /**
   * Serialize an AgentState for Redis persistence, dropping the `messages`
   * array first.
   *
   * `messages` is the dominant size driver of the serialized state — long
   * topics inline tool results and base64 media, pushing the blob past
   * Upstash's 10MB single-request limit, which throws and drops the op
   * outright (StateStorePersistError). It is also fully reconstructible: the
   * canonical rows live in the DB and every step rehydrates `state.messages`
   * from there on entry (`AgentRuntimeService.rehydrateStateMessagesFromDB`),
   * while the few out-of-band readers fall back to a DB query. So we never
   * serialize it into the persisted blob.
   *
   * Keep this in sync with the stream-event strip in `StreamEventManager`
   * (`stripStateForStream`) and the `done`-event strip in
   * `OperationTraceRecorder` — all drop the same reconstructible payload.
   *
   * Exception: when the working set carries a non-persisted (ephemeral /
   * suppressed) message — one with no DB row — the array is NOT reconstructible
   * from a query, so persist it in full. These ops are rare and short-lived
   * (group-member supervisor turns); the size win is forgone to avoid losing
   * the prompt.
   */
  private serializeStateForPersist(state: AgentState, slim: boolean): string {
    // Copies of the tool set are dropped against the full state, before the tool
    // set itself leaves the blob; `restoreSlimState` rebuilds them after it is
    // re-attached on load.
    const source = slim ? slimStateForPersist(state) : state;
    // `operationToolSet` is externalized to its own key (see
    // `externalizeToolSet`) and re-attached on load, so it never travels in the
    // blob. It is immutable after creation, so a single write per operation
    // replaces re-serializing ~300–400 KB of tool schemas at every step.
    const { operationToolSet: _toolSet, ...withoutToolSet } = source as AgentState & {
      operationToolSet?: unknown;
    };
    const persistable = withoutToolSet as AgentState & { messages?: unknown };
    if (
      !state.origin?.agentId ||
      !state.origin.topicId ||
      hasNonPersistedMessage(persistable.messages)
    ) {
      return JSON.stringify(persistable);
    }
    const { messages: _messages, ...rest } = persistable;
    return JSON.stringify(rest);
  }

  /**
   * Persist the operation's tool set to its own key, once per process.
   *
   * Write-once is guarded by the process cache: the first save in a process
   * writes the key and seeds the cache; every later save (each step of an
   * inline loop) finds the cache warm and skips the ~300–400 KB write
   * entirely — the save paths only refresh the key's TTL in lockstep with the
   * state blob. A queue redelivery lands in a fresh process and re-writes once,
   * which is negligible beside the per-step writes it removes.
   */
  private async externalizeToolSet(operationId: string, state: AgentState): Promise<void> {
    const toolSet = (state as { operationToolSet?: unknown }).operationToolSet;
    if (!toolSet) return;
    if (readToolSetCache(operationId)) return;
    const json = JSON.stringify(toolSet);
    await redisService.agentRuntimeState.saveToolSet(operationId, json);
    writeToolSetCache(operationId, json, redisService.agentRuntimeState.ttlSeconds);
  }

  /**
   * Re-attach the externalized tool set to a freshly loaded state. Served from
   * the process cache after the first read, so an inline loop reads it from
   * Redis at most once per process. A blob that still carries its tool set
   * inline — written by pre-externalization code during a rolling deploy — is
   * left untouched, and an operation whose key has genuinely gone degrades to
   * the same empty-tool-set fallback the selectors already apply.
   */
  private async rehydrateToolSet(operationId: string, state: AgentState): Promise<void> {
    if ((state as { operationToolSet?: unknown }).operationToolSet) return;
    let json = readToolSetCache(operationId);
    if (!json) {
      json = (await redisService.agentRuntimeState.getToolSet(operationId)) ?? undefined;
      if (json) {
        writeToolSetCache(operationId, json, redisService.agentRuntimeState.ttlSeconds);
      }
    }
    if (json) {
      (state as { operationToolSet?: unknown }).operationToolSet = JSON.parse(json);
    }
  }

  /**
   * Save Agent state
   */
  async saveAgentState(operationId: string, state: AgentState): Promise<void> {
    try {
      const slim = await resolveSlim(state.origin?.userId);
      await this.externalizeToolSet(operationId, state);
      const serializedState = this.serializeStateForPersist(state, slim);
      // One MULTI, like `saveStepResult`: `loadAgentStatus` reads the status
      // from the metadata hash, so it must never disagree with the blob.
      const metadata: Partial<AgentOperationMetadata> = {
        lastActiveAt: new Date().toISOString(),
        status: state.status,
        totalCost: state.cost?.total || 0,
        totalSteps: getLlmCallCount(state),
      };
      await redisService.agentRuntimeState.saveStateAndMetadata(
        operationId,
        serializedState,
        metadata,
      );

      // State change events are recorded through the events array in saveStepResult

      log('[%s] Saved state for step %d', operationId, state.stepCount);
    } catch (error) {
      console.error('Failed to save agent state:', error);
      throw error;
    }
  }

  /**
   * Load Agent state
   */
  async loadAgentState(operationId: string): Promise<AgentState | null> {
    try {
      const serializedState = await redisService.agentRuntimeState.getState(operationId);

      if (!serializedState) {
        return null;
      }

      // Blobs written before the typed `world` / `binding` slots existed carry
      // that context in `metadata`; lift it once here so readers see one shape.
      const state = normalizeAgentState(JSON.parse(serializedState) as AgentState);
      await this.rehydrateToolSet(operationId, state);
      // Unconditional, like the tool set: a blob saved with slimming on loads the
      // same whatever the flag says now.
      restoreSlimState(state);
      log('[%s] Loaded state (step %d)', operationId, state.stepCount);

      return state;
    } catch (error) {
      console.error('Failed to load agent state:', error);
      throw error;
    }
  }

  /**
   * Read only the persisted status. Both save paths write it to the metadata
   * hash in the same MULTI as the blob, so this is the blob's status without
   * downloading the blob, which can run to hundreds of KB. Falls back to the blob
   * only when the hash has no status field.
   */
  async loadAgentStatus(operationId: string): Promise<AgentState['status'] | null> {
    const status = await redisService.agentRuntimeState.getStatus(operationId);
    if (status) return status as AgentState['status'];
    return (await this.loadAgentState(operationId))?.status ?? null;
  }

  /**
   * Set the interrupt sentinel. The full state blob can run to hundreds of
   * KB (tool manifests, user memory, …), so the step-abort poller checks
   * this tiny key instead of re-downloading the blob every interval — the
   * blob's `status: 'interrupted'` stays the authoritative record.
   */
  async markInterrupted(operationId: string): Promise<void> {
    await redisService.agentRuntimeState.markInterrupted(operationId);
  }

  /**
   * Check the interrupt sentinel without loading the state blob.
   */
  async isInterrupted(operationId: string): Promise<boolean> {
    return redisService.agentRuntimeState.isInterrupted(operationId);
  }

  /**
   * Mirror the client's queued-messages flag into a tiny key beside the state,
   * for the same reason as the interrupt sentinel: the step boundary reads it
   * without loading the state blob. Clearing deletes the key.
   */
  async setQueuedMessages(operationId: string, pending: boolean): Promise<void> {
    await redisService.agentRuntimeState.setQueuedMessages(operationId, pending);
  }

  async hasQueuedMessages(operationId: string): Promise<boolean> {
    return redisService.agentRuntimeState.hasQueuedMessages(operationId);
  }

  /**
   * Save step execution result
   */
  async saveStepResult(operationId: string, stepResult: StepResult): Promise<void> {
    try {
      // Write-once before opening the pipeline; the inline loop warms the cache
      // on its first step and every later step skips the tool-set write.
      const slim = await resolveSlim(stepResult.newState.origin?.userId);
      await this.externalizeToolSet(operationId, stepResult.newState);

      const serializedState = this.serializeStateForPersist(stepResult.newState, slim);
      const stepData = {
        context: stepResult.nextContext,
        cost: stepResult.newState.cost?.total || 0,
        executionTime: stepResult.executionTime,
        status: stepResult.newState.status,
        stepIndex: stepResult.stepIndex,
        timestamp: Date.now(),
      };
      const metadata: Partial<AgentOperationMetadata> = {
        lastActiveAt: new Date().toISOString(),
        status: stepResult.newState.status,
        totalCost: stepResult.newState.cost?.total || 0,
        totalSteps: getLlmCallCount(stepResult.newState),
      };

      await redisService.agentRuntimeState.saveStepAndMetadata(
        operationId,
        serializedState,
        JSON.stringify(stepData),
        metadata,
      );

      log('[%s:%d] Saved step result', operationId, stepResult.stepIndex);
    } catch (error) {
      console.error('Failed to save step result:', error);
      throw error;
    }
  }

  /**
   * Get execution history
   */
  async getExecutionHistory(operationId: string, limit: number = 50): Promise<any[]> {
    try {
      const history = await redisService.agentRuntimeState.getStepHistoryRaw(operationId, limit);
      return history.map((item) => JSON.parse(item)).reverse(); // Earliest first
    } catch (error) {
      console.error('Failed to get execution history:', error);
      return [];
    }
  }

  /**
   * Get operation metadata
   */
  async getOperationMetadata(operationId: string): Promise<AgentOperationMetadata | null> {
    try {
      const metadata = await redisService.agentRuntimeState.getMetadataHash(operationId);

      if (Object.keys(metadata).length === 0) {
        return null;
      }

      return {
        acceptsMemberRuntimeEnd: metadata.acceptsMemberRuntimeEnd === 'true' || undefined,
        agentConfig: metadata.agentConfig ? JSON.parse(metadata.agentConfig) : undefined,
        createdAt: metadata.createdAt,
        lastActiveAt: metadata.lastActiveAt,
        modelRuntimeConfig: metadata.modelRuntimeConfig
          ? JSON.parse(metadata.modelRuntimeConfig)
          : undefined,
        mirrorToOperationId: metadata.mirrorToOperationId || undefined,
        status: metadata.status as AgentState['status'],
        streamOwnerUserId: metadata.streamOwnerUserId || undefined,
        totalCost: parseFloat(metadata.totalCost) || 0,
        totalSteps: parseInt(metadata.totalSteps) || 0,
        userId: metadata.userId,
        workspaceId: metadata.workspaceId,
      };
    } catch (error) {
      console.error('Failed to get operation metadata:', error);
      return null;
    }
  }

  /**
   * Create new operation metadata
   */
  async createOperationMetadata(
    operationId: string,
    data: {
      acceptsMemberRuntimeEnd?: boolean;
      agentConfig?: any;
      mirrorToOperationId?: string;
      modelRuntimeConfig?: any;
      streamOwnerUserId?: string;
      userId?: string;
      workspaceId?: string;
    },
  ): Promise<void> {
    try {
      const metadata: AgentOperationMetadata = {
        acceptsMemberRuntimeEnd: data.acceptsMemberRuntimeEnd,
        agentConfig: data.agentConfig,
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
        mirrorToOperationId: data.mirrorToOperationId,
        modelRuntimeConfig: data.modelRuntimeConfig,
        status: 'idle',
        streamOwnerUserId: data.streamOwnerUserId,
        totalCost: 0,
        totalSteps: 0,
        userId: data.userId,
        workspaceId: data.workspaceId,
      };

      // Serialize complex objects
      const redisData: Record<string, string> = {
        createdAt: metadata.createdAt,
        lastActiveAt: metadata.lastActiveAt,
        status: metadata.status,
        totalCost: metadata.totalCost.toString(),
        totalSteps: metadata.totalSteps.toString(),
      };

      if (metadata.userId) redisData.userId = metadata.userId;
      if (metadata.streamOwnerUserId) redisData.streamOwnerUserId = metadata.streamOwnerUserId;
      if (metadata.workspaceId) redisData.workspaceId = metadata.workspaceId;
      if (metadata.mirrorToOperationId)
        redisData.mirrorToOperationId = metadata.mirrorToOperationId;
      if (metadata.acceptsMemberRuntimeEnd) redisData.acceptsMemberRuntimeEnd = 'true';
      if (metadata.modelRuntimeConfig)
        redisData.modelRuntimeConfig = JSON.stringify(metadata.modelRuntimeConfig);
      if (metadata.agentConfig) redisData.agentConfig = JSON.stringify(metadata.agentConfig);

      await redisService.agentRuntimeState.saveMetadataHash(operationId, redisData);

      log('[%s] Created operation metadata', operationId);
    } catch (error) {
      console.error('Failed to create operation metadata:', error);
      throw error;
    }
  }

  /**
   * Delete all data for Agent operation
   */
  async deleteAgentOperation(operationId: string): Promise<void> {
    try {
      toolSetJsonCache.delete(operationId);
      await redisService.agentRuntimeState.deleteOperationKeys(operationId);
      log('Deleted operation %s', operationId);
    } catch (error) {
      console.error('Failed to delete agent operation:', error);
      throw error;
    }
  }

  /**
   * Get all active operations
   */
  async getActiveOperations(): Promise<string[]> {
    try {
      return await redisService.agentRuntimeState.listActiveOperationIds();
    } catch (error) {
      console.error('Failed to get active operations:', error);
      return [];
    }
  }

  /**
   * Clean up expired operation data
   */
  async cleanupExpiredOperations(): Promise<number> {
    try {
      const activeOperations = await this.getActiveOperations();
      let cleanedCount = 0;

      for (const operationId of activeOperations) {
        const metadata = await this.getOperationMetadata(operationId);

        if (metadata) {
          const lastActiveTime = new Date(metadata.lastActiveAt).getTime();
          const now = Date.now();
          const hoursSinceActive = (now - lastActiveTime) / (1000 * 60 * 60);

          // Clean up operations inactive for more than 2 hours
          if (hoursSinceActive > 2) {
            await this.deleteAgentOperation(operationId);
            cleanedCount++;
          }
        }
      }

      log('Cleaned up %d expired operations', cleanedCount);
      return cleanedCount;
    } catch (error) {
      console.error('Failed to cleanup expired operations:', error);
      return 0;
    }
  }

  /**
   * Get statistics
   */
  async getStats(): Promise<{
    activeOperations: number;
    completedOperations: number;
    errorOperations: number;
    totalOperations: number;
  }> {
    try {
      const operations = await this.getActiveOperations();
      const stats = {
        activeOperations: 0,
        completedOperations: 0,
        errorOperations: 0,
        totalOperations: operations.length,
      };

      for (const operationId of operations) {
        const metadata = await this.getOperationMetadata(operationId);

        if (metadata) {
          switch (metadata.status) {
            case 'running':
            case 'waiting_for_human': {
              stats.activeOperations++;
              break;
            }
            case 'done': {
              stats.completedOperations++;
              break;
            }
            case 'error':
            case 'interrupted': {
              stats.errorOperations++;
              break;
            }
          }
        }
      }

      return stats;
    } catch (error) {
      console.error('Failed to get stats:', error);
      return {
        activeOperations: 0,
        completedOperations: 0,
        errorOperations: 0,
        totalOperations: 0,
      };
    }
  }

  /**
   * The inline step loop's envelope for the step it is about to run. This is the
   * queue message that would otherwise be in flight — parked here instead, so a
   * redelivery arriving after the loop died can pick the operation back up from
   * where it actually stopped rather than from the delivered (older) step index.
   */
  async saveInlineResume(operationId: string, serialized: string): Promise<boolean> {
    try {
      await redisService.agentRuntimeState.saveInlineResume(operationId, serialized);
      return true;
    } catch (error) {
      // Reported, never swallowed: the caller must fall back to the queue, or
      // it would run the next step with no recovery path behind it at all.
      console.error('Failed to save inline resume pointer:', error);
      return false;
    }
  }

  /**
   * Deliberately not wrapped in a try/catch. "No envelope" and "could not read
   * the envelope" have opposite consequences: the first means run the delivered
   * step, the second means an operation may be mid-loop with nothing queued
   * behind it. Swallowing the error would ACK that delivery as stale and strand
   * the run, so the failure propagates and the queue retries instead.
   */
  async loadInlineResume(operationId: string): Promise<null | string> {
    return redisService.agentRuntimeState.loadInlineResume(operationId);
  }

  /**
   * Owner-scoped, and best-effort on failure: a stale envelope is harmless. It
   * only ever resumes a step whose index is ahead of the delivered one, and the
   * next step to park overwrites it — worst case it expires with the
   * operation's TTL. Deleting someone else's envelope is not harmless, hence
   * the ownership check.
   */
  async clearInlineResume(operationId: string, ownerId: string): Promise<void> {
    try {
      await redisService.agentRuntimeState.clearInlineResume(operationId, ownerId);
    } catch (error) {
      console.error('Failed to clear inline resume pointer:', error);
    }
  }

  async tryClaimStep(
    operationId: string,
    _stepIndex: number,
    ttlSeconds: number = 35,
    ownerId: string = Date.now().toString(),
  ): Promise<boolean> {
    try {
      return await redisService.agentRuntimeState.tryClaimStepLock(
        operationId,
        ttlSeconds,
        ownerId,
      );
    } catch (error) {
      // Fail-open: on Redis error, allow execution to proceed
      console.error('Failed to acquire step lock:', error);
      return true;
    }
  }

  async refreshStepLock(
    operationId: string,
    _stepIndex: number,
    ttlSeconds: number,
    ownerId?: string,
  ): Promise<boolean> {
    try {
      return await redisService.agentRuntimeState.refreshStepLock(operationId, ttlSeconds, ownerId);
    } catch (error) {
      console.error('Failed to refresh step lock:', error);
      return false;
    }
  }

  async releaseStepLock(operationId: string, _stepIndex: number, ownerId?: string): Promise<void> {
    try {
      await redisService.agentRuntimeState.releaseStepLock(operationId, ownerId);
    } catch (error) {
      console.error('Failed to release step lock:', error);
    }
  }

  /**
   * Close Redis connection
   */
  async disconnect(): Promise<void> {
    await redisService.agentRuntimeState.quit();
  }
}
