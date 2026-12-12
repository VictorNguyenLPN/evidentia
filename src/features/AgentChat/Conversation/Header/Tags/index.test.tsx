import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TitleTags } from './index';

const mocks = vi.hoisted(() => ({
  allowed: true,
  openRenameModal: vi.fn(),
  refreshProjectTopics: vi.fn(),
  topicId: 'topic-1' as string | undefined,
  updateTopicTitle: vi.fn(),
}));

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@/components/RenameModal', () => ({ openRenameModal: mocks.openRenameModal }));
vi.mock('@/features/Conversation/useAgentContext', () => ({
  useAgentContext: () => ({ agentId: 'agent-1', topicId: mocks.topicId }),
}));
vi.mock('@/hooks/useFetchActiveTopicDetail', () => ({ useFetchActiveTopicDetail: vi.fn() }));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: mocks.allowed }) }));
vi.mock('@/store/chat', () => ({
  useChatStore: (selector: (state: object) => unknown) =>
    selector({ updateTopicTitle: mocks.updateTopicTitle }),
}));
vi.mock('@/store/chat/selectors', () => ({
  topicSelectors: {
    getTopicById: (id: string) => () => ({ id, projectId: 'project-1', title: 'Original title' }),
  },
}));
vi.mock('@/store/projectWorkingDirectory', () => ({
  useProjectDirectoryStore: {
    getState: () => ({ refreshProjectTopics: mocks.refreshProjectTopics }),
  },
}));
vi.mock('@/store/session', () => ({ useSessionStore: () => false }));
vi.mock('@/store/session/selectors', () => ({ sessionSelectors: {} }));
vi.mock('./MemberCountTag', () => ({ MemberCountTag: () => null }));
vi.mock('./ThreadSwitcher', () => ({ ThreadSwitcher: () => null }));

describe('chat header title', () => {
  beforeEach(() => {
    mocks.allowed = true;
    mocks.topicId = 'topic-1';
    vi.clearAllMocks();
  });

  it('opens the current chat title for editing and updates its project sidebar on save', async () => {
    render(<TitleTags />);

    fireEvent.click(screen.getByRole('button', { name: 'rename: Original title' }));

    const [modal] = mocks.openRenameModal.mock.lastCall!;
    expect(modal.defaultValue).toBe('Original title');
    expect(modal.label).toBe('renameModal.nameLabel');
    await modal.onSave('Updated title');
    expect(mocks.updateTopicTitle).toHaveBeenCalledWith('topic-1', 'Updated title');
    expect(mocks.refreshProjectTopics).toHaveBeenCalledWith('project-1');
  });

  it('shows the title as plain text without edit permission', () => {
    mocks.allowed = false;
    render(<TitleTags />);

    expect(screen.getByText('Original title')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the new-chat label until a topic exists', () => {
    mocks.topicId = undefined;
    render(<TitleTags />);

    expect(screen.getByText('newTopic')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
