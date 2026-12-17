/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TopicList } from './index';

vi.mock('@/store/serverConfig', () => ({
  useServerConfigStore: (selector: (s: unknown) => unknown) => selector({ featureFlags: {} }),
}));

const pushMock = vi.hoisted(() => vi.fn());
const loadMoreTopicsMock = vi.hoisted(() => vi.fn());
const listeners = vi.hoisted(() => new Set<() => void>());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const permissionMock = vi.hoisted(() => ({
  create_content: true,
}));
const chatStoreStateMock = vi.hoisted(() => ({
  activeAgentId: 'agent-1',
  activeThreadId: undefined as string | undefined,
  activeTopicId: undefined as string | undefined,
  hasMore: true,
  isExpandingPageSize: false,
  isUndefinedTopics: false,
  loadMoreTopics: loadMoreTopicsMock,
  page: 0,
  topicLength: 0,
  topics: Array.from({ length: 21 }, (_, index) => ({
    id: String(index),
    title: `Chat ${index + 1}`,
  })),
}));
const skeletonRenderCount = vi.hoisted(() => ({ value: 0 }));
const userStoreStateMock = vi.hoisted(() => ({
  topicIncludeCompleted: false,
  topicSortBy: 'updatedAt',
}));

vi.mock('./TopicListSkeleton', () => ({
  TopicListSkeleton: () => {
    skeletonRenderCount.value += 1;
    return <div data-testid="topic-list-skeleton" />;
  },
}));

vi.mock('@/features/NavPanel/components/EmptyNavItem', () => ({
  EmptyNavItem: ({
    disabled,
    onClick,
    title,
  }: {
    disabled?: boolean;
    onClick: () => void;
    title: string;
  }) => (
    <button disabled={disabled} type="button" onClick={disabled ? undefined : onClick}>
      {title}
    </button>
  ),
}));

vi.mock('@/features/NavPanel/components/NavItem', () => ({
  NavItem: ({ onClick, title }: { onClick: () => void; title: string }) => (
    <button type="button" onClick={onClick}>
      {title}
    </button>
  ),
}));

vi.mock('@/features/NavPanel/components/SkeletonList', () => ({
  SkeletonList: () => <div data-testid="skeleton-list" />,
}));

vi.mock('@/hooks/useFetchChatTopics', () => ({
  useFetchChatTopics: vi.fn(),
}));

vi.mock('@/hooks/useFetchActiveTopicDetail', () => ({
  useFetchActiveTopicDetail: vi.fn(),
}));

vi.mock('@/hooks/usePermission', () => ({
  usePermission: (action: 'create_content') => ({
    allowed: permissionMock[action],
    reason: permissionMock[action] ? '' : 'requires member',
  }),
}));

vi.mock('@/hooks/useQueryRoute', () => ({
  useQueryRoute: () => ({
    push: pushMock,
  }),
}));

vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (state: typeof chatStoreStateMock) => unknown) => {
    useSyncExternalStore(subscribe, () => chatStoreStateMock.page);
    return selector(chatStoreStateMock);
  },
}));

vi.mock('@/store/chat/selectors', () => ({
  operationSelectors: { visiblyRunningTopicIds: () => [] },
  topicSelectors: {
    currentTopicLength: (state: { topicLength: number }) => state.topicLength,
    displayTopicsForSidebar: (limit: number) => (state: typeof chatStoreStateMock) =>
      state.topics.slice(0, limit),
    hasMoreTopics: (state: typeof chatStoreStateMock) => state.hasMore,
    isLoadingMoreTopics: () => false,
    loadMoreTopicsError: () => undefined,
    sidebarTopicLimit: (size: number) => (state: typeof chatStoreStateMock) =>
      size * (state.page + 1),
    isExpandingPageSize: (state: typeof chatStoreStateMock) => state.isExpandingPageSize,
    isUndefinedTopics: (state: { isUndefinedTopics: boolean }) => state.isUndefinedTopics,
  },
}));

vi.mock('@/store/global', () => ({
  useGlobalStore: (selector: (state: { topicPageSize: number }) => unknown) =>
    selector({ topicPageSize: 20 }),
}));

vi.mock('@/store/global/selectors', () => ({
  systemStatusSelectors: {
    topicPageSize: (state: { topicPageSize: number }) => state.topicPageSize,
  },
}));

vi.mock('@/store/user', () => ({
  getUserStoreState: () => userStoreStateMock,
  useUserStore: (selector: (state: typeof userStoreStateMock) => unknown) =>
    selector(userStoreStateMock),
}));

vi.mock('@/store/user/selectors', () => ({
  authSelectors: { isLoaded: () => true },
  preferenceSelectors: {
    topicIncludeCompleted: (state: { topicIncludeCompleted: boolean }) =>
      state.topicIncludeCompleted,
    topicSortBy: (state: { topicSortBy: string }) => state.topicSortBy,
  },
  userProfileSelectors: { userId: () => 'test-user-id' },
}));

vi.mock('@/hooks/useTopicOnlyMine', () => ({ useTopicOnlyMine: () => false }));

vi.mock('../hooks/useAgentTopicGroupMode', () => ({
  useAgentTopicGroupMode: () => ({ topicGroupMode: 'flat' }),
}));

vi.mock('../TopicListContent/ByProjectMode', () => ({
  ByProjectMode: () => <div data-testid="by-project-mode" />,
}));

vi.mock('../TopicListContent/ByTimeMode', () => ({
  ByTimeMode: () => <div data-testid="by-time-mode" />,
}));

vi.mock('./Item', () => ({
  TopicItem: () => <div data-testid="topic-item" />,
}));

describe('Agent topic list', () => {
  beforeEach(() => {
    pushMock.mockReset();
    loadMoreTopicsMock.mockReset();
    chatStoreStateMock.page = 0;
    permissionMock.create_content = true;
    chatStoreStateMock.hasMore = true;
    chatStoreStateMock.isExpandingPageSize = false;
    chatStoreStateMock.isUndefinedTopics = false;
    chatStoreStateMock.topicLength = 0;
    skeletonRenderCount.value = 0;
  });

  // The route loader seeds the persisted page before this mounts
  // (`agentChatTopicListLoader`), so a mount frame that shows the loading
  // placeholder is exactly the flash this must not reintroduce.
  it('renders the list on the mount commit when the session bucket already exists', () => {
    render(<TopicList />);

    expect(skeletonRenderCount.value).toBe(0);
    expect(screen.getByText('Chat 1')).toBeInTheDocument();
  });

  it('reveals the next page inline and hides the button at the end', () => {
    loadMoreTopicsMock.mockImplementation(() => {
      chatStoreStateMock.page = 1;
      chatStoreStateMock.hasMore = false;
      for (const listener of listeners) listener();
    });
    render(<TopicList />);
    expect(screen.queryByText('Chat 21')).toBeNull();

    const more = screen.getByRole('button', { name: /show more chats|topic\.showMoreChats/i });
    fireEvent.click(more);

    expect(loadMoreTopicsMock).toHaveBeenCalledOnce();
    expect(screen.getByText('Chat 1')).toBeInTheDocument();
    expect(screen.getByText('Chat 21')).toBeInTheDocument();
    expect(more).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the skeleton for a session whose bucket has not landed yet', () => {
    chatStoreStateMock.isUndefinedTopics = true;

    render(<TopicList />);

    expect(screen.getByTestId('topic-list-skeleton')).toBeInTheDocument();
  });
});

vi.mock('@/features/LegalChat/ChatSections', () => ({
  ChatSections: ({ topics }: { topics: typeof chatStoreStateMock.topics }) =>
    topics.map(({ id, title }) => <div key={id}>{title}</div>),
}));
