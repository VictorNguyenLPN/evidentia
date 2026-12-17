import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import { type useFileStore } from '@/store/file';
import { useFetchResources } from '@/store/file/slices/resource/hooks';
import { normalizeResourceListParams } from '@/store/file/slices/resource/projection';
import { FilesTabs, SortType } from '@/types/files';

import { usePrivateDocuments } from './usePrivateDocuments';

const mock = vi.hoisted(() => ({
  state: {} as ReturnType<typeof useFileStore.getState>,
  sync: {} as ReturnType<typeof useFetchResources>,
}));

vi.mock('@/store/file', () => ({
  useFileStore: (selector: (state: typeof mock.state) => unknown) => selector(mock.state),
}));
vi.mock('@/store/file/slices/resource/hooks', () => ({
  useFetchResources: vi.fn(() => mock.sync),
}));

beforeEach(() => {
  mock.state = { resourceListReplica: { entries: {} } } as typeof mock.state;
  mock.sync = {} as typeof mock.sync;
});

it('requests owned files and pages in My documents and only shared items in Share with me', () => {
  const { rerender } = renderHook(
    ({ view }: { view: 'mine' | 'shared' }) => usePrivateDocuments('contract', FilesTabs.All, view),
    { initialProps: { view: 'mine' } },
  );

  expect(useFetchResources).toHaveBeenLastCalledWith(
    expect.objectContaining({ flatDocuments: true, personalSharesOnly: false, q: 'contract' }),
  );
  expect(vi.mocked(useFetchResources).mock.lastCall?.[0]?.sourceFilter).toBeUndefined();

  rerender({ view: 'shared' });
  expect(useFetchResources).toHaveBeenLastCalledWith(
    expect.objectContaining({ flatDocuments: true, personalSharesOnly: true, q: 'contract' }),
  );
});

it('waits for server confirmation before showing shared rows from the matching query', () => {
  const items = [{ id: 'docs_shared' }];
  const entry = { source: 'storage' } as NonNullable<
    (typeof mock.state)['resourceListReplica']['entries']['current']
  >;
  mock.state.resourceListReplica.entries.current = entry;
  mock.state.resourceListEntry = {
    items,
    queryParams: normalizeResourceListParams({
      category: FilesTabs.All,
      flatDocuments: true,
      personalSharesOnly: true,
      q: 'contract',
      showFilesInKnowledgeBase: true,
      sortType: SortType.Desc,
    }),
  } as typeof mock.state.resourceListEntry;

  const { result, rerender } = renderHook(() =>
    usePrivateDocuments('contract', FilesTabs.All, 'shared'),
  );
  expect(result.current).toMatchObject({ documents: undefined, isLoading: true });

  entry.source = 'server';
  mock.sync.isValidating = true;
  rerender();
  expect(result.current).toMatchObject({ documents: undefined, isLoading: true });

  mock.sync.isValidating = false;
  rerender();
  expect(result.current).toMatchObject({ documents: items, isLoading: false });

  mock.sync.error = new Error('Could not verify current access');
  rerender();
  expect(result.current).toMatchObject({ documents: undefined, isLoading: false });
});
