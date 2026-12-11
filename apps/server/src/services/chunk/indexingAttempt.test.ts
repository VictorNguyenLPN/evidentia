// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';

import { AsyncTaskModel } from '@/database/models/asyncTask';
import type { FileModel } from '@/database/models/file';
import type { FileItem } from '@/database/schemas';
import type { Transaction } from '@/database/types';
import { AsyncTaskStatus, FILE_INDEXING_STOPPED, type FileIndexingStatus } from '@/types/asyncTask';

import { createIndexingAttempt, FileIndexingStopped } from './indexingAttempt';

vi.mock('@/database/models/asyncTask', () => ({ AsyncTaskModel: vi.fn() }));

const setup = (status: FileIndexingStatus, chunkTaskId = 'task') => {
  const update = vi.fn();
  vi.mocked(AsyncTaskModel).mockImplementation(function () {
    return { findById: vi.fn().mockResolvedValue({ status }), update } as unknown as AsyncTaskModel;
  });
  const withIndexingLock: FileModel['withIndexingLock'] = (_, run) =>
    run({ chunkTaskId } as FileItem, {} as Transaction);
  return {
    attempt: createIndexingAttempt({
      fileId: 'file',
      fileModel: { withIndexingLock } as FileModel,
      stage: 'chunk',
      taskId: 'task',
      userId: 'user',
    }),
    update,
  };
};

describe('indexing attempt writes', () => {
  it.each([
    [FILE_INDEXING_STOPPED, 'task'],
    [AsyncTaskStatus.Processing, 'replacement'],
  ])('discards late writes for status %s and current task %s', async (status, currentTask) => {
    const { attempt, update } = setup(status, currentTask);
    const persist = vi.fn();

    await expect(attempt.commit(persist)).rejects.toBeInstanceOf(FileIndexingStopped);
    await expect(attempt.update({ status: AsyncTaskStatus.Error })).resolves.toBe(false);
    expect(persist).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('lets the current running attempt publish', async () => {
    const { attempt, update } = setup(AsyncTaskStatus.Processing);
    const persist = vi.fn();

    await attempt.commit(persist);
    await expect(attempt.update({ status: AsyncTaskStatus.Success })).resolves.toBe(true);
    expect(persist).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith('task', { status: AsyncTaskStatus.Success });
  });
});
