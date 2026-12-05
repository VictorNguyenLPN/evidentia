import {
  type CreatePendingTaskResultParams,
  findRecoverableTaskResultCallbackScopes,
  type TaskResultCallbackReceipt,
  TaskResultCallbackRedisOps,
  type TaskResultCallbackScope,
} from '@/server/services/taskResultBridge/storeOps';

import { getRawRuntimeRedisClient } from './client';

export interface TaskResultScopeRef {
  originTopicId: string;
  userId: string;
  workspaceId?: string;
}

const createOps = (scope: TaskResultScopeRef) =>
  new TaskResultCallbackRedisOps(
    scope.userId,
    scope.originTopicId,
    scope.workspaceId,
    getRawRuntimeRedisClient(),
  );

/** Task-result callback receipt queues and recovery index in Redis. */
export const taskResultCallback = {
  isAvailable(): boolean {
    return getRawRuntimeRedisClient() !== null;
  },

  async findRecoverableScopes(): Promise<TaskResultCallbackScope[]> {
    return findRecoverableTaskResultCallbackScopes(getRawRuntimeRedisClient());
  },

  async createPending(
    scope: TaskResultScopeRef,
    params: CreatePendingTaskResultParams,
  ): Promise<void> {
    await createOps(scope).createPending(params);
  },

  async getDeliveredChunkCount(scope: TaskResultScopeRef, operationId: string): Promise<number> {
    return createOps(scope).getDeliveredChunkCount(operationId);
  },

  async markDeliveryChunk(
    scope: TaskResultScopeRef,
    operationId: string,
    deliveredChunkCount: number,
  ): Promise<void> {
    await createOps(scope).markDeliveryChunk(operationId, deliveredChunkCount);
  },

  async claimPending(scope: TaskResultScopeRef): Promise<TaskResultCallbackReceipt[]> {
    return createOps(scope).claimPending();
  },

  async attachCreatorOperation(
    scope: TaskResultScopeRef,
    ids: string[],
    creatorOperationId: string,
  ): Promise<void> {
    await createOps(scope).attachCreatorOperation(ids, creatorOperationId);
  },

  async areDelivered(scope: TaskResultScopeRef, ids: string[]): Promise<boolean> {
    return createOps(scope).areDelivered(ids);
  },

  async release(scope: TaskResultScopeRef, ids: string[], error: string): Promise<void> {
    await createOps(scope).release(ids, error);
  },

  async resetStaleProcessing(scope: TaskResultScopeRef): Promise<void> {
    await createOps(scope).resetStaleProcessing();
  },

  async settle(scope: TaskResultScopeRef, ids: string[]): Promise<void> {
    await createOps(scope).settle(ids);
  },
};
