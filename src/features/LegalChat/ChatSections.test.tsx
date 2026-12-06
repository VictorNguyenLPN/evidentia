import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ChatTopic } from '@/types/topic';

import { ChatSections } from './ChatSections';

const navigate = vi.hoisted(() => vi.fn());
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => navigate,
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name: string }) =>
      key === 'pinned'
        ? 'Pinned'
        : key === 'sidebar.chats'
          ? 'Chat'
          : key === 'actions.addNewTopic'
            ? 'Start New Topic'
            : `${key}:${options?.name}`,
  }),
}));
vi.mock('@/features/NavPanel/components/SectionTitle', () => ({
  SectionTitle: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  useSectionTriggerStyle: () => ({}),
}));
vi.mock('@/features/AgentSidebar/Topic/List/Item', () => ({
  TopicItem: ({ title }: { title: string }) => <div>{title}</div>,
}));

const topic = (id: string, favorite = false): ChatTopic => ({
  id,
  title: id,
  favorite,
  createdAt: 0,
  updatedAt: 0,
});

describe('sidebar chat sections', () => {
  it('collapses and expands Chat and Pinned independently', async () => {
    render(<ChatSections topics={[topic('normal'), topic('saved', true)]} />);
    const chats = screen.getByRole('region', { name: 'Chat' });
    const pins = screen.getByRole('region', { name: 'Pinned' });
    fireEvent.click(within(chats).getByText('Chat'));
    await waitFor(() => expect(screen.getByText('normal')).not.toBeVisible());
    expect(screen.getByText('saved')).toBeVisible();
    fireEvent.click(within(pins).getByRole('button'));
    await waitFor(() => expect(screen.getByText('saved')).not.toBeVisible());
    fireEvent.click(
      within(chats).getByRole('button', { name: /sidebar.(collapse|expand)Section/ }),
    );
    expect(screen.getByText('normal')).toBeVisible();
  });

  it('excludes project conversations from both standalone sections, including pinned ones', () => {
    render(
      <ChatSections
        topics={[
          topic('standalone'),
          { ...topic('project-chat'), projectId: 'project-a' },
          { ...topic('project-pinned', true), projectId: 'project-b' },
        ]}
      />,
    );
    expect(screen.getByText('standalone')).toBeTruthy();
    expect(screen.queryByText('project-chat')).toBeNull();
    expect(screen.queryByText('project-pinned')).toBeNull();
  });

  it('renders pinned conversations in a separate section before Chat', () => {
    render(<ChatSections topics={[topic('normal'), topic('pinned-chat', true)]} />);
    expect(
      within(screen.getByRole('region', { name: 'Pinned' })).getByText('pinned-chat'),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Chat' })).queryByText('pinned-chat'),
    ).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Chat' })).getByText('normal')).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Pinned', 'Chat']);
  });

  it('moves a chat between sections when its persisted pin state changes', () => {
    const { rerender } = render(<ChatSections topics={[topic('conversation')]} />);
    expect(screen.queryByRole('region', { name: 'Pinned' })).toBeNull();
    rerender(<ChatSections topics={[topic('conversation', true)]} />);
    expect(
      within(screen.getByRole('region', { name: 'Pinned' })).getByText('conversation'),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Chat' })).queryByText('conversation'),
    ).toBeNull();
    rerender(<ChatSections topics={[topic('conversation')]} />);
    expect(screen.queryByRole('region', { name: 'Pinned' })).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Chat' })).getByText('conversation'),
    ).toBeTruthy();
  });

  it('updates the empty state when the first chat is added or the last is removed', () => {
    const view = render(<ChatSections topics={[]} />);
    expect(screen.getByText('Start New Topic')).toBeVisible();
    view.rerender(<ChatSections topics={[topic('First chat')]} />);
    expect(screen.queryByText('Start New Topic')).toBeNull();
    expect(screen.getByText('First chat')).toBeVisible();
    view.rerender(<ChatSections topics={[]} />);
    expect(screen.getByText('Start New Topic')).toBeVisible();
  });

  it('shows the Chat empty state when only project chats exist', () => {
    render(<ChatSections topics={[{ ...topic('Project chat'), projectId: 'a' }]} />);
    expect(screen.getByText('Start New Topic')).toBeVisible();
    expect(screen.queryByText('Project chat')).toBeNull();
  });

  it('starts a chat from the empty action', () => {
    render(<ChatSections topics={[]} />);
    fireEvent.click(screen.getByText('Start New Topic'));
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('shows hover info only for the icon action, not the labeled heading', async () => {
    const user = userEvent.setup();
    render(<ChatSections topics={[topic('Existing chat')]} />);
    const heading = screen.getByRole('button', { name: /sidebar.collapseSection/ });
    await user.hover(heading);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(document.querySelector('[data-popup-open]')).toBeNull();
    await user.unhover(heading);
    await user.hover(screen.getByRole('button', { name: 'Start New Topic' }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    expect(screen.getByRole('button', { name: 'Start New Topic' })).toHaveAttribute(
      'data-popup-open',
    );
  });

  it('starts a chat from the heading without collapsing the section', () => {
    render(<ChatSections topics={[topic('Existing chat')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start New Topic' }));
    expect(navigate).toHaveBeenCalledWith('/');
    expect(screen.getByText('Existing chat')).toBeVisible();
    expect(screen.getByRole('button', { name: /sidebar.collapseSection/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('keeps the Chat heading and create button for an empty history', async () => {
    render(<ChatSections topics={[]} />);
    expect(screen.getByRole('heading', { name: 'Chat' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pinned' })).toBeNull();
    expect(screen.getByText('Start New Topic')).toBeVisible();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Chat' })).getByRole('button', {
        name: /sidebar.(collapse|expand)Section/,
      }),
    );
    await waitFor(() => expect(screen.getByText('Start New Topic')).not.toBeVisible());
  });
});
