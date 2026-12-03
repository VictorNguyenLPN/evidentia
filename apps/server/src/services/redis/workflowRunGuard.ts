import {
  assertWorkflowRunAllowed,
  clearWorkflowRunGuard,
  listWorkflowRunGuards,
  setWorkflowRunGuard,
} from '@/server/workflows/runGuard/store';
import type {
  WorkflowRunGuardCheckScope,
  WorkflowRunGuardMutationScope,
  WorkflowRunGuardValue,
} from '@/server/workflows/runGuard/types';

import { getDefaultRedisClient } from './client';

const requireDefaultRedis = async () => {
  const redis = await getDefaultRedisClient();
  if (!redis) throw new Error('Redis is required for workflow run guard mutations');
  return redis;
};

/** Workflow execution run-guard state stored in the default Redis keyspace. */
export const workflowRunGuard = {
  async assertAllowed(scope: WorkflowRunGuardCheckScope): Promise<void> {
    const redis = await getDefaultRedisClient();
    await assertWorkflowRunAllowed(redis, scope);
  },

  async clear(scope: WorkflowRunGuardMutationScope) {
    return clearWorkflowRunGuard(await requireDefaultRedis(), scope);
  },

  async list() {
    return listWorkflowRunGuards(await requireDefaultRedis());
  },

  async set(input: {
    scope: WorkflowRunGuardMutationScope;
    ttlSeconds?: number;
    value: WorkflowRunGuardValue;
  }) {
    return setWorkflowRunGuard(await requireDefaultRedis(), input);
  },
};
