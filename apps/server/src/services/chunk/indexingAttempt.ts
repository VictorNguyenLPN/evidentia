import { AsyncTaskModel } from '@/database/models/asyncTask';
import type { FileModel } from '@/database/models/file';
import type { Transaction } from '@/database/types';
import { AsyncTaskStatus, FILE_INDEXING_STOPPED, type FileIndexingStage } from '@/types/asyncTask';

export class FileIndexingStopped extends Error {}

export const fileIndexTaskKey = (stage: FileIndexingStage) =>
  stage === 'chunk' ? 'chunkTaskId' : 'embeddingTaskId';

export const createIndexingAttempt = ({
  fileId,
  fileModel,
  stage,
  taskId,
  userId,
  workspaceId,
}: {
  fileId: string;
  fileModel: FileModel;
  stage: FileIndexingStage;
  taskId: string;
  userId: string;
  workspaceId?: string;
}) => {
  const write = (run: (tx: Transaction, tasks: AsyncTaskModel) => Promise<unknown>) =>
    fileModel.withIndexingLock(fileId, async (file, tx) => {
      if (file?.[fileIndexTaskKey(stage)] !== taskId) return false;
      const tasks = new AsyncTaskModel(tx, userId, workspaceId);
      const task = await tasks.findById(taskId);
      if (!task || task.status === FILE_INDEXING_STOPPED || task.status === AsyncTaskStatus.Success)
        return false;
      await run(tx, tasks);
      return true;
    });

  return {
    commit: async (run: Parameters<typeof write>[0]) => {
      if (!(await write(run))) throw new FileIndexingStopped();
    },
    update: (value: Parameters<AsyncTaskModel['update']>[1]) =>
      write((_, tasks) => tasks.update(taskId, value)),
  };
};
