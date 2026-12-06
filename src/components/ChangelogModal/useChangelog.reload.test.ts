/**
 * @vitest-environment happy-dom
 *
 * The "What's new" modal paints the previous session's changelog before the
 * network answers. Each "reload" re-imports the module graph (fresh stores,
 * fresh SWR cache) over the same localStorage / IndexedDB.
 */
import { randomUUID } from 'node:crypto';

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type PropsWithChildren } from 'react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const scope = vi.hoisted(() => ({ current: '' }));
const changelog = vi.hoisted(() => ({ getReleases: vi.fn(), getReleaseByTag: vi.fn() }));

vi.mock('@/libs/swr/useCacheScope', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCacheScope: () => scope.current,
  isScopeTrusted: () => true,
  useCacheScope: () => scope.current,
}));
vi.mock('@/libs/swr', async (importOriginal) => {
  const swr = await import('swr');
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    mutate: swr.mutate,
    useClientDataSWR: swr.default,
  };
});
vi.mock('@/libs/trpc/client', () => ({
  lambdaClient: {
    changelog: {
      getReleases: { query: changelog.getReleases },
      getReleaseByTag: { query: changelog.getReleaseByTag },
    },
  },
}));

const INDEX = [{ date: '2026-11-01', id: 'v2-3', versionRange: ['2.3.0'] }];
const post = (title: string) => ({
  content: `${title} body`,
  date: new Date('2026-11-01'),
  description: 'summary',
  rawTitle: title,
  tags: ['changelog'],
  title,
});

const pending = () => new Promise<never>(() => {});

const wrapper = ({ children }: PropsWithChildren) =>
  createElement(SWRConfig, { value: { dedupingInterval: 0, provider: () => new Map() } }, children);

/** A fresh module graph: what a page reload starts from (storage survives). */
const reload = async () => {
  cleanup();
  vi.resetModules();
  changelog.getReleases.mockReset();
  changelog.getReleaseByTag.mockReset();
  const { useChangelogModalIndex, useChangelogModalPost } = await import('./useChangelog');
  return () =>
    renderHook(
      () => ({ index: useChangelogModalIndex(), post: useChangelogModalPost('v2-3', 'en-US') }),
      { wrapper },
    );
};

/** Let the server answer reach the persisted copy before the next reload. */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe('changelog modal across a reload', { timeout: 60_000 }, () => {
  beforeEach(() => {
    scope.current = `changelog-user-${randomUUID()}:personal`;
  });

  afterEach(() => {
    cleanup();
  });

  const visitOnce = async () => {
    const render = await reload();
    changelog.getReleases.mockResolvedValue(INDEX);
    changelog.getReleaseByTag.mockResolvedValue(post('Release 2.3'));
    const { result } = render();
    await waitFor(() => expect(result.current.post?.title).toBe('Release 2.3'));
    await settle();
  };

  it('paints the last index and post before the network answers, then swaps in the fresh post', async () => {
    await visitOnce();

    const render = await reload();
    changelog.getReleases.mockImplementation(pending);
    let answer: (value: unknown) => void = () => {};
    changelog.getReleaseByTag.mockImplementation(
      () => new Promise((resolve) => (answer = resolve)),
    );
    const { result } = render();

    await waitFor(() => expect(result.current.index).toEqual(INDEX));
    await waitFor(() => expect(result.current.post?.title).toBe('Release 2.3'));
    expect(result.current.post?.content).toBe('Release 2.3 body');
    expect(changelog.getReleaseByTag).toHaveBeenCalledWith({ id: 'v2-3', locale: 'en-US' });

    await act(async () => answer(post('Release 2.3 (edited)')));
    await waitFor(() => expect(result.current.post?.title).toBe('Release 2.3 (edited)'));
  });

  it('keeps the last index and post when the refresh fails', async () => {
    await visitOnce();

    const render = await reload();
    changelog.getReleases.mockRejectedValue(new Error('offline'));
    changelog.getReleaseByTag.mockRejectedValue(new Error('offline'));
    const { result } = render();
    await settle();

    expect(result.current.index).toEqual(INDEX);
    expect(result.current.post?.title).toBe('Release 2.3');
  });

  it('ignores legacy LobeHub caches and settles empty when Evidentia has no releases', async () => {
    const { AppLocalStorage, AppIndexedDBStorage } = await import('@/libs/replica/storage');
    const legacyIndex = [
      { date: '2026-08-03', id: '2026-08-03-home-dashboard', versionRange: ['2.2.12'] },
    ];
    for (const version of [1, 2]) {
      await new AppLocalStorage({ namespace: `replica:changelogIndex:v${version}` }).set(
        { queryKey: 'default', scope: scope.current },
        { data: legacyIndex, updatedAt: Date.now() },
      );
      await new AppIndexedDBStorage({ namespace: `replica:changelogPost:v${version}` }).set(
        { queryKey: JSON.stringify(['v2-3', 'en-US']), scope: scope.current },
        { data: post('LobeHub release'), updatedAt: Date.now() },
      );
    }
    const render = await reload();
    let answer: (data: unknown) => void = () => {};
    changelog.getReleases.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    changelog.getReleaseByTag.mockImplementation(pending);
    const { result } = render();
    await settle();
    expect(result.current.index).toBeUndefined();
    expect(result.current.post).toBeUndefined();
    await act(async () => answer([]));
    await waitFor(() => expect(result.current.index).toEqual([]));
  });

  it('does not paint another identity’s copy', async () => {
    await visitOnce();

    scope.current = `changelog-user-${randomUUID()}:personal`;
    const render = await reload();
    changelog.getReleases.mockImplementation(pending);
    changelog.getReleaseByTag.mockImplementation(pending);
    const { result } = render();
    await settle();

    expect(result.current.index).toBeUndefined();
    expect(result.current.post).toBeUndefined();
  });
});
