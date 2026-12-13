import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useFetchResources } from '@/store/file/slices/resource/hooks';
import { FilesTabs } from '@/types/files';

import { usePrivateDocuments } from './usePrivateDocuments';

vi.mock('@/store/file', () => ({ useFileStore: () => undefined }));
vi.mock('@/store/file/slices/resource/hooks', () => ({ useFetchResources: vi.fn(() => ({})) }));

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
