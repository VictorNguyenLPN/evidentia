import { describe, expect, it, vi } from 'vitest';

import { testService } from '~test-utils';

import { AiProviderService, aiProviderService } from './index';

const mutate = vi.hoisted(() => vi.fn());
vi.mock('@/libs/trpc/client', () => ({
  lambdaClient: { aiProvider: { toggleProviderEnabled: { mutate } } },
}));

describe('aiProviderService', () => {
  testService(AiProviderService);

  it('returns the provider ranks after toggling', async () => {
    const ranks = [{ id: 'provider', sort: 2 }];
    mutate.mockResolvedValueOnce(ranks);

    await expect(aiProviderService.toggleProviderEnabled('provider', true)).resolves.toEqual(ranks);
    expect(mutate).toHaveBeenLastCalledWith({ enabled: true, id: 'provider' });
  });

  it('propagates a rejected toggle', async () => {
    const error = new Error('Toggle rejected');
    mutate.mockRejectedValueOnce(error);

    await expect(aiProviderService.toggleProviderEnabled('provider', true)).rejects.toBe(error);
  });
});
