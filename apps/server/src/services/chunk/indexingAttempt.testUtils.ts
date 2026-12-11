import { AsyncTaskModel } from '@/database/models/asyncTask';
import type { Transaction } from '@/database/types';

import type { createIndexingAttempt } from './indexingAttempt';

export const mockIndexingAttempt: typeof createIndexingAttempt = ({
  taskId,
  userId,
  workspaceId,
}) => {
  const tx = {} as Transaction;
  const tasks = new AsyncTaskModel(tx, userId, workspaceId);
  return {
    commit: async (run) => {
      await run(tx, tasks);
    },
    update: async (value) => {
      await tasks.update(taskId, value);
      return true;
    },
  };
};
