import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { LegalProjects } from './Projects';

const create = vi.hoisted(() => vi.fn());
vi.mock('./CreateProjectModal', () => ({ openCreateLegalProjectModal: create }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key === 'legalDemo.sidebarTitle' ? 'Project' : key === 'create.title' ? 'New project' : key,
  }),
}));
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/features/NavPanel/components/SectionTitle', () => ({
  SectionTitle: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  useSectionTriggerStyle: () => ({}),
}));
vi.mock('@/store/project', () => ({
  useLoadedProjectList: () => [
    { id: 'a', name: 'Project A' },
    { id: 'b', name: 'Project B' },
  ],
  useProjectStore: (selector: (state: unknown) => unknown) =>
    selector({ useFetchProjectList: () => ({ error: undefined, revalidate: vi.fn() }) }),
}));
vi.mock('@/store/agent', () => ({ useAgentStore: () => 'legal-agent' }));
vi.mock('@/store/projectWorkingDirectory', () => ({
  useProjectDirectoryStore: (selector: (state: unknown) => unknown) =>
    selector({
      useFetchProjectTopics: () => ({ hasData: true, error: undefined, revalidate: vi.fn() }),
    }),
  useProjectTopics: () => [
    { id: 'regular', title: 'Regular chat', favorite: false, agentId: 'legal-agent' },
    { id: 'pinned', title: 'Pinned chat', favorite: true, agentId: 'legal-agent' },
  ],
}));
vi.mock('@/features/AgentSidebar/Topic/List/Item', () => ({
  TopicItem: ({ title }: { title: string }) => <div data-testid="project-chat">{title}</div>,
}));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => vi.fn(),
}));
vi.mock('@/features/NavPanel/components/NavItem', () => ({
  NavItem: ({ title }: { title: string }) => <div data-testid="project-row">{title}</div>,
}));

describe('legal project section', () => {
  it('keeps pinned chats first inside their project without a separate pinned heading', () => {
    render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getAllByTestId('project-chat').map((row) => row.textContent)).toEqual([
      'Pinned chat',
      'Regular chat',
    ]);
    expect(screen.queryByRole('heading', { name: /pinned/i })).toBeNull();
  });

  it('provides a heading and create action with no project pin', () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Project' })).toBeTruthy();
    expect(screen.getAllByTestId('project-row').map((row) => row.textContent)).toEqual([
      'Project A',
      'Project B',
    ]);
    expect(screen.queryByRole('button', { name: /pin/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'New project' }));
    expect(create).toHaveBeenCalledOnce();
  });
  it('collapses the project list while keeping the plus available', () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    const toggle = screen.getByRole('button', { name: 'sidebar.collapseSection' });
    fireEvent.click(toggle);
    expect(screen.getByText('Project A')).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'New project' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'sidebar.expandSection' }));
    expect(screen.getByText('Project A')).toBeVisible();
  });
});
