/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MobileNavDrawerContext } from '@/features/NavPanel/MobileDrawerContext';

import { TopicListScopeContext } from '../TopicListScope';
import { useTopicNavigation } from './useTopicNavigation';

const switchTopicMock = vi.hoisted(() => vi.fn());
const toggleMobileTopicMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());
const pathnameMock = vi.hoisted(() => vi.fn());
const focusTopicPopupMock = vi.hoisted(() => vi.fn());
const chatStoreStateMock = vi.hoisted(() => ({
  activeAgentId: 'agent-1' as string | undefined,
  activeTopicId: undefined as string | undefined,
  switchTopic: undefined as unknown,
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
    expect(pushMock).toHaveBeenCalledWith('/?project=project-a&chat=chat-a', { replace: true });
    expect(switchTopicMock).not.toHaveBeenCalled();
  });

  it('opens legal conversations at the workspace root from the library', async () => {
    pathnameMock.mockReturnValue('/team/resource');
    workspaceStoreStateMock.activeWorkspaceId = 'workspace-1';
    const { result } = renderHook(() => useTopicNavigation());
    await act(async () => result.current.navigateToTopic('saved-topic'));
    expect(pushMock).toHaveBeenCalledWith('/team/?chat=saved-topic', { replace: true });
    expect(switchTopicMock).not.toHaveBeenCalled();
  });

  it('closes the Web navigation drawer when selecting a conversation there', async () => {
    pathnameMock.mockReturnValue('/');
    const closeDrawer = vi.fn();
    const { result } = renderHook(() => useTopicNavigation(), {
      wrapper: ({ children }) => (
        <MobileNavDrawerContext value={closeDrawer}>{children}</MobileNavDrawerContext>
      ),
    });

    await act(async () => result.current.navigateToTopic('saved-topic'));

    expect(pushMock).toHaveBeenCalledWith('/?chat=saved-topic', { replace: true });
    expect(closeDrawer).toHaveBeenCalledOnce();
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
});
