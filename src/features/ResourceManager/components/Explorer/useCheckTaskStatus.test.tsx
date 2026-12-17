import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AsyncTaskStatus } from '@/types/asyncTask';

import { useCheckTaskStatus } from './useCheckTaskStatus';

const polling = vi.hoisted(() => ({
  identity: 'first-list',
  patch: vi.fn(),
  request: vi.fn(),
}));
vi.mock('@/services/resource', () => ({
  resourceService: { getResourceStatusesByIds: polling.request },
}));
vi.mock('@/store/file', () => ({
  getChunkTargetId: ({ id }: { id: string }) => id,
  useFileStore: Object.assign(
    (selector: (state: { creatingEmbeddingTaskIds: string[] }) => unknown) =>
      selector({ creatingEmbeddingTaskIds: [] }),
    {
      getState: () => ({
        getResourceListIdentity: () => polling.identity,
        patchLocalResourceStatuses: polling.patch,
      }),
    },
  ),
}));
vi.mock('@/store/file/slices/resource/projection', () => ({
  resourceListResource: { scope: { use: () => 'account-scope' } },
}));

it('limits the active list to one status request and drops a response from the previous list', async () => {
  vi.useFakeTimers();
  let finish!: (items: unknown[]) => void;
  polling.request.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const items = [{ id: 'file', sourceType: 'file', embeddingStatus: AsyncTaskStatus.Processing }];
  const { rerender, unmount } = renderHook(() => useCheckTaskStatus(items));
  try {
    await act(async () => vi.advanceTimersByTimeAsync(15_000));
    expect(polling.request).toHaveBeenCalledExactlyOnceWith(['file']);
    polling.identity = 'second-list';
    rerender();
    const current = [{ id: 'file', embeddedChunkCount: 2 }];
    polling.request.mockResolvedValueOnce(current);
    await act(async () => vi.advanceTimersByTimeAsync(5_000));
    await act(async () => finish([{ id: 'file', embeddedChunkCount: 1 }]));
    expect(polling.patch).toHaveBeenCalledExactlyOnceWith(current);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});
