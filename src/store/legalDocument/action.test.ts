import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { legalDocumentService } from '@/services/legalDocument';
import type { SharedLegalDocument } from '@/types/legalDocument';

import { legalDocumentActions } from './action';
import { legalDocumentSelectors } from './selectors';
import { useLegalDocumentStore } from './store';

vi.mock('@/libs/swr', () => ({
  mutate: vi.fn(async () => undefined),
  useClientDataSWR: vi.fn(() => ({ isValidating: false, mutate: vi.fn() })),
}));
vi.mock('@/services/legalDocument', () => ({
  legalDocumentService: { list: vi.fn(), get: vi.fn() },
}));

const law: SharedLegalDocument = {
  documentType: 'Luật',
  id: 'one',
  title: 'Law',
  identity: '1',
  effectDate: null,
  effectStatus: null,
  issueDate: null,
  sourceUrl: 'https://vbpl.vn/example',
  updatedAt: new Date('2025-01-02T00:00:00Z'),
  warningCount: 0,
  body: { preamble: [], sections: [] },
};

const syncDetail = async (id: string) => {
  renderHook(() => legalDocumentActions.useFetchDetail(id));
  const { useClientDataSWR } = await import('@/libs/swr');
  const call = vi
    .mocked(useClientDataSWR)
    .mock.calls.findLast(
      ([key]) =>
        Array.isArray(key) && key[0] === 'replica:sync' && key[1] === 'sharedLegalDocument',
    );
  const [, fetcher, config] = call as unknown as [
    unknown,
    () => Promise<unknown>,
    { onSuccess: (data: unknown) => void; onError: (error: unknown) => void },
  ];
  return { fetcher, config };
};

beforeEach(() => {
  legalDocumentActions.reset();
  vi.clearAllMocks();
});

describe('shared-law replica', () => {
  it('keeps detail responses keyed by document instead of showing the previous law', async () => {
    vi.mocked(legalDocumentService.get).mockResolvedValue(law);
    const { fetcher, config } = await syncDetail('one');
    config.onSuccess(await fetcher());
    expect(legalDocumentSelectors.detail('one')(useLegalDocumentStore.getState())).toEqual(law);
    expect(legalDocumentSelectors.detail('two')(useLegalDocumentStore.getState())).toBeUndefined();
  });
  it('leaves failed detail unsettled and accepts a later successful retry', async () => {
    const error = new Error('Temporary failure');
    vi.mocked(legalDocumentService.get).mockRejectedValueOnce(error).mockResolvedValueOnce(law);
    const { fetcher, config } = await syncDetail('one');
    try {
      config.onSuccess(await fetcher());
    } catch (error) {
      config.onError(error);
    }
    expect(legalDocumentSelectors.detail('one')(useLegalDocumentStore.getState())).toBeUndefined();
    config.onSuccess(await fetcher());
    expect(legalDocumentSelectors.detail('one')(useLegalDocumentStore.getState())).toEqual(law);
  });
  it('discards an in-flight response after resetting the user context', async () => {
    let finish!: (value: SharedLegalDocument) => void;
    vi.mocked(legalDocumentService.get).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { fetcher, config } = await syncDetail('one');
    const pending = fetcher();
    legalDocumentActions.reset();
    finish(law);
    config.onSuccess(await pending);
    expect(legalDocumentSelectors.detail('one')(useLegalDocumentStore.getState())).toBeUndefined();
  });
});
