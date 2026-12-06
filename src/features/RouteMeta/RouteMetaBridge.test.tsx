import { BRANDING_NAME } from '@lobechat/business-const';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import type * as ReactModule from 'react';
import { lazy } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DynamicRouteMeta, DynamicRouteMetaProps } from '@/spa/router/routeMeta';

import { RouteMetaBridge } from './RouteMetaBridge';
import { usePublishDynamicRouteMeta } from './usePublishDynamicRouteMeta';

const mocks = vi.hoisted(() => {
  interface MockMatch {
    data: unknown;
    handle: unknown;
    id: string;
    params: Record<string, string | undefined>;
    pathname: string;
    search?: string;
  }

  const store = {
    listeners: new Set<() => void>(),
    matches: [] as MockMatch[],
    setMatches: (matches: MockMatch[]) => {
      store.matches = matches;
      for (const listener of store.listeners) {
        listener();
      }
    },
  };

  return {
    echoTranslationKeys: false,
    getSnapshot: () => store.matches,
    setMatches: store.setMatches,
    subscribe: (listener: () => void) => {
      store.listeners.add(listener);
      return () => {
        store.listeners.delete(listener);
      };
    },
  };
});

const createDynamicMeta = (
  resolve: (params: Record<string, string | undefined>) => DynamicRouteMeta,
) => {
  const TestDynamicMeta = ({ onResolve, params }: DynamicRouteMetaProps) => {
    usePublishDynamicRouteMeta(resolve(params), onResolve);

    return null;
  };

  return TestDynamicMeta;
};

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => (mocks.echoTranslationKeys ? key : `translated:${key}`),
  }),
}));

vi.mock('react-router', async () => {
  const React = await vi.importActual<typeof ReactModule>('react');

  return {
    useMatches: () => React.useSyncExternalStore(mocks.subscribe, mocks.getSnapshot),
    useLocation: () => {
      const matches = React.useSyncExternalStore(mocks.subscribe, mocks.getSnapshot);
      const match = matches.at(-1);
      return { pathname: match?.pathname ?? '/', search: match?.search ?? '' };
    },
  };
});

describe('RouteMetaBridge', () => {
  const ChatDynamicMeta = createDynamicMeta(() => ({ title: 'Chat A' }));
  const TopicDynamicMeta = createDynamicMeta((params) => ({
    title: `Topic ${params.topicId ?? params.topic}`,
  }));

  afterEach(() => {
    cleanup();
    document.title = '';
    mocks.echoTranslationKeys = false;
    mocks.setMatches([]);
  });

  it('clears dynamic meta when the matched route has no route meta handle', async () => {
    mocks.setMatches([
      {
        data: undefined,
        handle: {
          meta: {
            DynamicMeta: ChatDynamicMeta,
            titleKey: 'navigation.chat',
          },
        },
        id: 'routes/agent',
        params: { aid: 'agent-a' },
        pathname: '/agent/agent-a',
      },
    ]);

    render(<RouteMetaBridge />);

    await waitFor(
      () => {
        expect(document.title).toBe(`Chat A · ${BRANDING_NAME}`);
      },
      { timeout: 2000 },
    );

    act(() => {
      mocks.setMatches([
        {
          data: undefined,
          handle: undefined,
          id: 'routes/agent-profile',
          params: { aid: 'agent-a' },
          pathname: '/agent/agent-a/profile',
        },
      ]);
    });

    await waitFor(() => {
      expect(document.title).toBe(BRANDING_NAME);
    });
  });

  it('keeps the previous title when switching params within the same route', async () => {
    const titleSets: string[] = [];
    const titleDescriptor = Object.getOwnPropertyDescriptor(document, 'title');
    let titleStore = '';
    Object.defineProperty(document, 'title', {
      configurable: true,
      get: () => titleStore,
      set: (value: string) => {
        titleStore = value;
        titleSets.push(value);
      },
    });

    try {
      const makeMatch = (topicId: string) => ({
        data: undefined,
        handle: {
          meta: {
            DynamicMeta: TopicDynamicMeta,
            titleKey: 'navigation.chat',
          },
        },
        id: 'routes/agent',
        params: { topicId },
        pathname: `/agent/${topicId}`,
      });

      mocks.setMatches([makeMatch('a')]);
      render(<RouteMetaBridge />);

      await waitFor(() => {
        expect(document.title).toBe(`Topic a · ${BRANDING_NAME}`);
      });

      titleSets.length = 0;

      act(() => {
        mocks.setMatches([makeMatch('b')]);
      });

      await waitFor(() => {
        expect(document.title).toBe(`Topic b · ${BRANDING_NAME}`);
      });

      expect(titleSets).not.toContain(`translated:navigation.chat · ${BRANDING_NAME}`);
    } finally {
      if (titleDescriptor) Object.defineProperty(document, 'title', titleDescriptor);
    }
  });

  it('passes search params to dynamic route meta', async () => {
    mocks.setMatches([
      {
        data: undefined,
        handle: {
          meta: {
            DynamicMeta: TopicDynamicMeta,
            titleKey: 'navigation.groupChat',
          },
        },
        id: 'routes/group',
        params: { gid: 'group-a' },
        pathname: '/group/group-a',
        search: '?topic=t1',
      },
    ]);

    render(<RouteMetaBridge />);

    await waitFor(() => {
      expect(document.title).toBe(`Topic t1 · ${BRANDING_NAME}`);
    });
  });

  it('resolves route metadata from a lazy dynamic component', async () => {
    const LazyDynamicMeta = lazy(async () => ({
      default: createDynamicMeta(() => ({ title: 'Lazy chat' })),
    }));

    mocks.setMatches([
      {
        data: undefined,
        handle: {
          meta: {
            DynamicMeta: LazyDynamicMeta,
            titleKey: 'navigation.chat',
          },
        },
        id: 'routes/lazy-agent',
        params: { aid: 'agent-lazy' },
        pathname: '/agent/agent-lazy',
      },
    ]);

    render(<RouteMetaBridge />);

    await waitFor(() => {
      expect(document.title).toBe(`Lazy chat · ${BRANDING_NAME}`);
    });
  });

  it('publishes empty dynamic meta for a static route without DynamicMeta', async () => {
    mocks.setMatches([
      {
        data: undefined,
        handle: { meta: { titleKey: 'navigation.settings' } },
        id: 'routes/settings',
        params: {},
        pathname: '/settings',
      },
    ]);

    render(<RouteMetaBridge />);

    await waitFor(() => {
      expect(document.title).toBe(`translated:navigation.settings · ${BRANDING_NAME}`);
    });
  });

  it('does not write raw translation keys into document title while route labels are unresolved', async () => {
    mocks.echoTranslationKeys = true;
    mocks.setMatches([
      {
        data: undefined,
        handle: {
          meta: {
            DynamicMeta: createDynamicMeta(() => ({})),
            titleKey: 'navigation.home',
          },
        },
        id: 'routes/workspace-home',
        params: { workspaceSlug: 'acme' },
        pathname: '/acme',
      },
    ]);

    render(<RouteMetaBridge />);

    await waitFor(() => {
      expect(document.title).toBe(BRANDING_NAME);
    });
  });
});
