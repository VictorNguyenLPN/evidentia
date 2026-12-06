import { afterEach, describe, expect, it, vi } from 'vitest';

import { cacheScope, identityOnlyScope, replicaSWRDriver } from './index';

const source = vi.hoisted(() => ({ scope: 'u1:workspace-a', trusted: false }));
vi.mock('@/libs/swr/useCacheScope', () => ({
  getCacheScope: () => source.scope,
  isScopeTrusted: () => source.trusted,
  useCacheScope: () => source.scope,
}));
// Importing the replica must not read mutate from a partially initialized SWR module.
vi.mock('@/libs/swr', () => ({ useClientDataSWR: vi.fn() }));

afterEach(() => {
  source.scope = 'u1:workspace-a';
  source.trusted = false;
});

describe('replica cache scopes', () => {
  it('imports under a partial SWR module without reading mutate eagerly', () => {
    expect(replicaSWRDriver).toBeDefined();
  });

  it('follows the live user/workspace scope and writes only after identity is trusted', () => {
    expect(cacheScope.canHydrate?.()).toBe(true);
    expect(cacheScope.canPersist()).toBe(false);
    expect(cacheScope.get()).toBe('u1:workspace-a');
    source.scope = 'u2:workspace-b';
    source.trusted = true;
    expect(cacheScope.get()).toBe('u2:workspace-b');
    expect(cacheScope.canPersist()).toBe(true);
    expect(identityOnlyScope.get()).toBe('u2:*');
    source.trusted = false;
    expect(identityOnlyScope.canPersist()).toBe(false);
  });
});
