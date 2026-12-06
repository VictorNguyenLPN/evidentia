/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TopicListScopeContext } from '../TopicListScope';
import {
  useNavigateToAgentTopics,
  useOpenActiveAgentTopics,
  useTopicNavigation,
} from './useTopicNavigation';

const switchTopicMock = vi.hoisted(() => vi.fn());
const toggleMobileTopicMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());
const pathnameMock = vi.hoisted(() => vi.fn());
const focusTopicPopupMock = vi.hoisted(() => vi.fn());
const chatStoreStateMock = vi.hoisted(() => ({
  activeAgentId: 'agent-1' as string | undefined,
  activeTopicId: undefined as string | undefined,
  switchTopic: undefined as unknown,
  openAllTopicsDrawer: vi.fn(),
}));
const workspaceStoreStateMock = vi.hoisted(() => ({
  activeWorkspaceId: null as string | null,
  workspaces: [{ id: 'workspace-1', slug: 'team' }],
}));

vi.mock('@/features/TopicPopupGuard/useTopicPopupsRegistry', () => ({
  useFocusTopicPopup: () => focusTopicPopupMock,
}));

vi.mock('@/hooks/useQueryRoute', () => ({
  useQueryRoute: () => ({
    push: pushMock,
  }),
}));

vi.mock('@/hooks/useActiveLocation', () => ({
  useActiveLocation: () => ({ hash: '', pathname: pathnameMock(), search: '' }),
}));

vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector(chatStoreStateMock as unknown as Record<string, unknown>),
}));

vi.mock('@/store/global', () => ({
  useGlobalStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      toggleMobileTopic: toggleMobileTopicMock,
    }),
}));

vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () =>
    workspaceStoreStateMock.workspaces.find(
      (workspace) => workspace.id === workspaceStoreStateMock.activeWorkspaceId,
    )?.slug ?? null,
}));

describe('useTopicNavigation', () => {
  it('keeps a legal project conversation in its project when selected', async () => {
    pathnameMock.mockReturnValue('/');
    const { result } = renderHook(() => useTopicNavigation(), {
      wrapper: ({ children }) => (
        <TopicListScopeContext value={{ projectId: 'project-a' }}>{children}</TopicListScopeContext>
      ),
    });
    await act(async () => result.current.navigateToTopic('chat-a'));
    expect(pushMock).toHaveBeenCalledWith('/?project=project-a&topic=chat-a', { replace: true });
    expect(switchTopicMock).not.toHaveBeenCalled();
  });

  it('opens legal conversations at the workspace root from the library', async () => {
    pathnameMock.mockReturnValue('/team/resource');
    workspaceStoreStateMock.activeWorkspaceId = 'workspace-1';
    const { result } = renderHook(() => useTopicNavigation());
    await act(async () => result.current.navigateToTopic('saved-topic'));
    expect(pushMock).toHaveBeenCalledWith('/team/?topic=saved-topic', { replace: true });
    expect(switchTopicMock).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    pathnameMock.mockReset();
    focusTopicPopupMock.mockReset();
    pushMock.mockReset();
    switchTopicMock.mockReset();
    toggleMobileTopicMock.mockReset();
    chatStoreStateMock.activeAgentId = 'agent-1';
    chatStoreStateMock.activeTopicId = undefined;
    chatStoreStateMock.switchTopic = switchTopicMock;
    workspaceStoreStateMock.activeWorkspaceId = null;
  });

  it('offers no topics-page entry before an agent is active', () => {
    chatStoreStateMock.activeAgentId = undefined;

    const { result } = renderHook(() => useOpenActiveAgentTopics());

    expect(result.current).toBeUndefined();
  });
  it('opens history in the drawer without an agent-management route', () => {
    const { result } = renderHook(() => useNavigateToAgentTopics());
    act(() => result.current('agent-1'));
    expect(chatStoreStateMock.openAllTopicsDrawer).toHaveBeenCalledOnce();
    expect(pushMock).not.toHaveBeenCalled();
  });
});
