import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { ChatTopic } from '@/types/topic';

import { ChatSections } from './ChatSections';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name: string }) =>
      key === 'pinned' ? 'Pinned' : key === 'sidebar.chats' ? 'Chat' : `${key}:${options?.name}`,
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
  it('collapses and expands Chat and Pinned independently', () => {
    render(<ChatSections topics={[topic('normal'), topic('saved', true)]} />);
    const chats = screen.getByRole('region', { name: 'Chat' });
    const pins = screen.getByRole('region', { name: 'Pinned' });
    fireEvent.click(within(chats).getByRole('button'));
    expect(screen.getByText('normal')).not.toBeVisible();
    expect(screen.getByText('saved')).toBeVisible();
    fireEvent.click(within(pins).getByRole('button'));
    expect(screen.getByText('saved')).not.toBeVisible();
    fireEvent.click(within(chats).getByRole('button'));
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

  it('keeps the Chat heading for an empty history', () => {
    render(<ChatSections topics={[]} />);
    expect(screen.getByRole('heading', { name: 'Chat' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Pinned' })).toBeNull();
  });
});
