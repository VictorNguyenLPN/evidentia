import { redisService } from '@/server/services/redis';

import {
  type CreatePendingTaskResultParams,
  findRecoverableTaskResultCallbackScopes,
  type TaskResultCallbackReceipt,
  type TaskResultCallbackRedis,
  TaskResultCallbackRedisOps,
  type TaskResultCallbackScope,
} from './storeOps';

export type { TaskResultCallbackReceipt, TaskResultCallbackScope } from './storeOps';

export class TaskResultCallbackRedisStore {
  private readonly ops?: TaskResultCallbackRedisOps;
  private readonly scope: { originTopicId: string; userId: string; workspaceId?: string };

  constructor(
    userId: string,
    originTopicId: string,
    workspaceId?: string,
    redis?: TaskResultCallbackRedis | null,
  ) {
    this.scope = { originTopicId, userId, workspaceId };

    if (redis !== undefined) {
      this.ops = new TaskResultCallbackRedisOps(userId, originTopicId, workspaceId, redis);
      return;
    }

    if (!redisService.taskResultCallback.isAvailable()) {
      throw new Error('Redis is required for task result callbacks');
    }
  }

  static async findRecoverableScopes(
    redis?: TaskResultCallbackRedis | null,
  ): Promise<TaskResultCallbackScope[]> {
    if (redis !== undefined) {
      return findRecoverableTaskResultCallbackScopes(redis);
    }

    return redisService.taskResultCallback.findRecoverableScopes();
  }

  async createPending(params: CreatePendingTaskResultParams): Promise<void> {
    if (this.ops) return this.ops.createPending(params);
    return redisService.taskResultCallback.createPending(this.scope, params);
  }

  async getDeliveredChunkCount(operationId: string): Promise<number> {
    if (this.ops) return this.ops.getDeliveredChunkCount(operationId);
    return redisService.taskResultCallback.getDeliveredChunkCount(this.scope, operationId);
  }

  async markDeliveryChunk(operationId: string, deliveredChunkCount: number): Promise<void> {
    if (this.ops) return this.ops.markDeliveryChunk(operationId, deliveredChunkCount);
    return redisService.taskResultCallback.markDeliveryChunk(
      this.scope,
      operationId,
      deliveredChunkCount,
    );
  }

  async claimPending(): Promise<TaskResultCallbackReceipt[]> {
    if (this.ops) return this.ops.claimPending();
    return redisService.taskResultCallback.claimPending(this.scope);
  }

  async attachCreatorOperation(ids: string[], creatorOperationId: string): Promise<void> {
    if (this.ops) return this.ops.attachCreatorOperation(ids, creatorOperationId);
    return redisService.taskResultCallback.attachCreatorOperation(
      this.scope,
      ids,
      creatorOperationId,
    );
  }

  async areDelivered(ids: string[]): Promise<boolean> {
    if (this.ops) return this.ops.areDelivered(ids);
    return redisService.taskResultCallback.areDelivered(this.scope, ids);
  }

  async release(ids: string[], error: string): Promise<void> {
    if (this.ops) return this.ops.release(ids, error);
    return redisService.taskResultCallback.release(this.scope, ids, error);
  }

  async resetStaleProcessing(): Promise<void> {
    if (this.ops) return this.ops.resetStaleProcessing();
    return redisService.taskResultCallback.resetStaleProcessing(this.scope);
  }

  async settle(ids: string[]): Promise<void> {
    if (this.ops) return this.ops.settle(ids);
    return redisService.taskResultCallback.settle(this.scope, ids);
  }
}
