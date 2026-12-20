import type { FavoriteItem } from '@lobechat/types';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComponentType, ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAIN_SIDEBAR_EXCLUDE_TRIGGERS } from '@/const/topic';
import type { NavItemProps } from '@/features/NavPanel/components/NavItem';

import { ChatSections } from './ChatSections';
import { LegalConversations } from './Conversations';
import { LegalProjects } from './Projects';

const { create, settings, navigate, copyToClipboard, confirmDelete, deleteProject, updateProject } =
  vi.hoisted(() => ({
    create: vi.fn(),
    settings: vi.fn(),
    navigate: vi.fn(),
    copyToClipboard: vi.fn().mockResolvedValue(undefined),
    confirmDelete: vi.fn(),
    deleteProject: vi.fn().mockResolvedValue(undefined),
    updateProject: vi.fn().mockResolvedValue(undefined),
  }));
const projectAvatar = vi.hoisted(() => ({ value: undefined as string | undefined }));
const chats = vi.hoisted(() => ({
  hasData: true,
  error: undefined as unknown,
  topics: [] as {
    id: string;
    title: string;
    favorite: boolean;
    pinnedAt?: Date;
    agentId: string;
    trigger?: string;
  }[],
}));
const projectList = vi.hoisted(() => ({
  rows: undefined as { id: string; name: string; pinnedAt?: Date }[] | undefined,
  error: undefined as unknown,
}));
const favorites = vi.hoisted(() => ({ rows: [] as FavoriteItem[], remove: vi.fn() }));
const standaloneChats = [
  { createdAt: 0, favorite: true, id: 'standalone-pin', title: 'Standalone pinned', updatedAt: 0 },
  { createdAt: 0, favorite: false, id: 'standalone-chat', title: 'Standalone chat', updatedAt: 0 },
];
beforeEach(() => {
  favorites.rows = [];
  projectAvatar.value = undefined;
  projectList.rows = [
    { id: 'a', name: 'Project A' },
    { id: 'b', name: 'Project B' },
  ];
  projectList.error = undefined;
  chats.hasData = true;
  chats.error = undefined;
  chats.topics = [
    { id: 'regular', title: 'Regular chat', favorite: false, agentId: 'legal-agent' },
    { id: 'pinned', title: 'Pinned chat', favorite: true, agentId: 'legal-agent' },
  ];
});
vi.mock('@/store/serverConfig', () => ({
  useServerConfigStore: (selector: (state: { isMobile: boolean }) => unknown) =>
    selector({ isMobile: false }),
}));
vi.mock('@lobehub/ui', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  copyToClipboard,
}));
vi.mock('@/hooks/useAppOrigin', () => ({ useAppOrigin: () => 'https://evidentia.example' }));
vi.mock('@/components/AsyncError', () => ({
  AsyncError: () => <div role="alert">Request failed</div>,
}));
vi.mock('@/features/Favorites', async () => ({
  ...(await import('@/features/Favorites/FavoriteIcon')),
  useFetchFavorites: () => ({ revalidate: vi.fn() }),
}));
vi.mock('@/store/home', () => ({
  useHomeStore: (selector: (state: unknown) => unknown) =>
    selector({ favoriteListMap: { list: favorites.rows }, removeFavorite: favorites.remove }),
}));
vi.mock('@/store/home/selectors', () => ({
  favoriteSelectors: { favoriteList: () => favorites.rows },
}));
vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => null,
}));
vi.mock('@/features/AgentSidebar/Topic/List', () => ({
  TopicList: () => <ChatSections topics={standaloneChats} />,
}));
vi.mock('@/features/Projects/DeleteProjectModal', () => ({
  createDeleteProjectModal: confirmDelete,
}));
vi.mock('./ProjectSettingsModal', () => ({
  openProjectSettingsModal: (id?: string) => (id ? settings(id) : create()),
}));
vi.mock('react-i18next', () => {
  const labels: Record<string, string> = {
    'create.title': 'New project',
    'favorite.section': 'Favorites',
    'legal.sidebarTitle': 'Project',
    'pinned': 'Pinned',
    'sharedLegal.unknown': 'Not specified',
    'sidebar.chats': 'Chat',
  };
  return { useTranslation: () => ({ t: (key: string) => labels[key] ?? key }) };
});
vi.mock('@/hooks/usePermission', () => ({ usePermission: () => ({ allowed: true }) }));
vi.mock('@/features/NavPanel/components/SectionTitle', () => ({
  SectionTitle: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  useSectionTriggerStyle: () => ({}),
}));
vi.mock('@/store/project', () => ({
  useLoadedProjectList: () =>
    projectList.rows?.map((project) => ({
      ...project,
      avatar: project.id === 'a' ? projectAvatar.value : undefined,
    })),
  useProjectStore: (selector: (state: unknown) => unknown) =>
    selector({
      deleteProject,
      updateProject,
      useFetchProjectList: () => ({ error: projectList.error, revalidate: vi.fn() }),
    }),
}));
vi.mock('@/store/agent', () => ({ useAgentStore: () => 'legal-agent' }));
vi.mock('@/store/projectWorkingDirectory', () => ({
  useProjectDirectoryStore: (selector: (state: unknown) => unknown) =>
    selector({
      useFetchProjectTopics: () => ({
        hasData: chats.hasData,
        error: chats.error,
        revalidate: vi.fn(),
      }),
    }),
  useProjectTopics: () => chats.topics,
}));
vi.mock('@/features/AgentSidebar/Topic/List/Item', () => ({
  TopicItem: ({ title }: { title: string }) => <div data-testid="project-chat">{title}</div>,
}));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => navigate,
}));
vi.mock('@/features/NavPanel/components/NavItem', async (importOriginal) => {
  const { NavItem } = await importOriginal<{ NavItem: ComponentType<NavItemProps> }>();
  return {
    NavItem: (props: NavItemProps) => (
      <NavItem
        {...props}
        data-testid={props['aria-expanded'] === undefined ? undefined : 'project-row'}
      />
    ),
  };
});

describe('legal project section', () => {
  it('shows document favorites and leaves legacy chat favorites in the conversation sections', () => {
    const sidebar = () => (
      <MemoryRouter initialEntries={['/?project=a&chat=regular']}>
        <LegalConversations />
      </MemoryRouter>
    );
    const view = render(sidebar());
    expect(screen.queryByRole('region', { name: 'Favorites' })).not.toBeInTheDocument();

    favorites.rows = [
      ...standaloneChats.map(({ id, title }) => ({
        icon: null,
        id,
        path: '/agent/legacy/' + id,
        targetId: id,
        title,
        type: 'topic' as const,
      })),
      {
        icon: null,
        id: 'regular',
        path: '/agent/legacy/regular',
        targetId: 'regular',
        title: 'Regular chat',
        type: 'topic',
      },
      {
        icon: null,
        id: 'page',
        path: '/resource/page/one',
        targetId: 'docs_one',
        title: 'Favorite Page',
        type: 'page',
      },
      {
        icon: null,
        id: 'file',
        path: '/spaces?item=file_one',
        targetId: 'file_one',
        title: 'Favorite File',
        type: 'file',
      },
      {
        documentNumber: '01/2025/QH15',
        icon: null,
        id: 'law',
        path: '/public-documents/law-one',
        targetId: 'law-one',
        title: 'Favorite Law',
        type: 'legalDocument',
      },
      {
        icon: null,
        id: 'law-no-number',
        path: '/public-documents/law-no-number',
        targetId: 'law-no-number',
        title: 'Cached law title without number',
        type: 'legalDocument',
      },
      {
        icon: null,
        id: 'library',
        path: '/spaces/libraries/kb_1',
        targetId: 'kb_1',
        title: 'Retired library favorite',
        type: 'library',
      },
      {
        icon: null,
        id: 'project',
        path: '/project/a',
        targetId: 'a',
        title: 'Legacy project favorite',
        type: 'project',
      },
    ];
    view.rerender(sidebar());
    const section = screen.getByRole('region', { name: 'Favorites' });
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Favorites', 'Project', 'Pinned', 'Chat']);
    expect(
      within(section)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual([
      '/spaces?item=docs_one',
      '/spaces?item=file_one',
      '/public-documents/law-one',
      '/public-documents/law-no-number',
    ]);
    expect(within(section).getByRole('link', { name: '01/2025/QH15' })).toBeVisible();
    expect(within(section).getByRole('link', { name: 'Not specified' })).toBeVisible();
    expect(within(section).queryByText('Favorite Law')).not.toBeInTheDocument();
    expect(within(section).queryByText('Cached law title without number')).not.toBeInTheDocument();
    expect(within(section).queryByText('Regular chat')).not.toBeInTheDocument();
    expect(within(section).queryByText('Standalone pinned')).not.toBeInTheDocument();
    expect(within(section).queryByText('Standalone chat')).not.toBeInTheDocument();
    expect(within(section).queryByText('Legacy project favorite')).not.toBeInTheDocument();
    expect(within(section).queryByText('Retired library favorite')).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Project' })).getByText('Regular chat'),
    ).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'Pinned' })).getByText('Standalone pinned'),
    ).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'Chat' })).getByText('Standalone chat'),
    ).toBeVisible();

    favorites.rows = favorites.rows.filter(({ type }) => type === 'project' || type === 'topic');
    view.rerender(sidebar());
    expect(screen.queryByRole('region', { name: 'Favorites' })).not.toBeInTheDocument();
    expect(screen.getByText('Standalone chat')).toBeVisible();
  });

  it('offers project creation in the empty section and keeps it available after collapse', async () => {
    projectList.rows = [];
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByText('sidebar.emptyAction')).toBeVisible();
    fireEvent.click(screen.getByText('sidebar.emptyAction'));
    expect(create).toHaveBeenCalledOnce();
    expect(screen.queryByTestId('project-row')).toBeNull();
    expect(screen.queryByRole('button', { name: 'New project' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'sidebar.collapseSection' }));
    await waitFor(() => expect(screen.getByText('sidebar.emptyAction')).not.toBeVisible());
    expect(screen.getByRole('button', { name: 'New project' })).toBeVisible();
  });

  it.each([undefined, new Error('network')])(
    'does not report no projects before a successful load (%s)',
    (error) => {
      projectList.rows = undefined;
      projectList.error = error;
      render(
        <MemoryRouter>
          <LegalProjects />
        </MemoryRouter>,
      );
      expect(screen.queryByText('sidebar.emptyAction')).toBeNull();
      if (error) expect(screen.getByRole('alert')).toHaveTextContent('Request failed');
    },
  );

  it('replaces the project empty state when the first project is created', () => {
    projectList.rows = [];
    const view = render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByText('sidebar.emptyAction')).toBeVisible();
    projectList.rows = [{ id: 'first', name: 'First project' }];
    view.rerender(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.queryByText('sidebar.emptyAction')).toBeNull();
    expect(screen.getByText('First project')).toBeVisible();
  });

  it('shows the empty message only after opening a project with no chats', () => {
    chats.topics = [];
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.queryByText('management.actions.newChat')).toBeNull();
    fireEvent.click(screen.getByText('Project A'));
    expect(screen.getByText('management.actions.newChat')).toBeTruthy();
    expect(screen.queryByTestId('project-chat')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('expands a project with the keyboard without opening a draft', () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    const project = screen.getByRole('button', { name: 'Project A' });
    fireEvent.keyDown(project, { key: 'Enter' });
    expect(project).toHaveAttribute('aria-expanded', 'true');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('collapses an open project without leaving its active conversation', () => {
    render(
      <MemoryRouter initialEntries={['/?project=a&chat=regular']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Project A'));
    expect(screen.getAllByTestId('project-row')[0]).toHaveAttribute('aria-expanded', 'false');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens the destination project when an existing conversation is opened from outside the sidebar', () => {
    const OpenProjectChat = () => {
      const navigate = useNavigate();
      return <button onClick={() => navigate('/?project=b&chat=regular')}>Open saved chat</button>;
    };
    render(
      <MemoryRouter>
        <OpenProjectChat />
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Project B' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open saved chat' }));
    expect(screen.getByRole('button', { name: 'Project B' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText('Regular chat')).toBeVisible();
    const list = screen.getByText('Regular chat').closest('[data-topic-list-root]');
    expect(list?.id).toBe(
      screen.getByRole('button', { name: 'Project B' }).getAttribute('aria-controls'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Project B' }));
    expect(screen.getByRole('button', { name: 'Project B' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('starts a chat in the empty project from its create action', () => {
    chats.topics = [];
    render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('management.actions.newChat'));
    expect(navigate).toHaveBeenCalledWith('/?project=a');
    expect(screen.queryByTestId('project-chat')).toBeNull();
  });

  it('shows the empty message when no visible chats remain after filtering', () => {
    chats.topics = [
      { id: 'other', title: 'Other agent', favorite: false, agentId: 'other-agent' },
      {
        id: 'system',
        title: 'Background task',
        favorite: false,
        agentId: 'legal-agent',
        trigger: MAIN_SIDEBAR_EXCLUDE_TRIGGERS[0],
      },
    ];
    render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByText('management.actions.newChat')).toBeTruthy();
    expect(screen.queryByTestId('project-chat')).toBeNull();
  });

  it.each([undefined, new Error('network')])(
    'does not claim the project is empty before a successful load (%s)',
    (error) => {
      chats.hasData = false;
      chats.error = error;
      chats.topics = [];
      render(
        <MemoryRouter initialEntries={['/?project=a']}>
          <LegalProjects />
        </MemoryRouter>,
      );
      expect(screen.queryByText('management.actions.newChat')).toBeNull();
      if (error) expect(screen.getByRole('alert')).toHaveTextContent('Request failed');
    },
  );

  it('replaces the empty message with the first chat after it is saved', () => {
    chats.topics = [];
    const view = render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByText('management.actions.newChat')).toBeTruthy();
    chats.topics = [{ id: 'first', title: 'First chat', favorite: false, agentId: 'legal-agent' }];
    view.rerender(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.queryByText('management.actions.newChat')).toBeNull();
    expect(screen.getByTestId('project-chat')).toHaveTextContent('First chat');
  });

  it('keeps pinned chats first inside their project without a separate pinned heading', () => {
    chats.topics.push({
      agentId: 'legal-agent',
      favorite: true,
      id: 'latest-pin',
      pinnedAt: new Date(1),
      title: 'Latest pin',
    });
    render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getAllByTestId('project-chat').map((row) => row.textContent)).toEqual([
      'Latest pin',
      'Pinned chat',
      'Regular chat',
    ]);
    expect(screen.queryByRole('heading', { name: /pinned/i })).toBeNull();
  });

  it('puts the most recently pinned project first and offers to unpin it', async () => {
    projectList.rows = [
      { id: 'unplaced', name: 'Unpinned project' },
      { id: 'a', name: 'Project A', pinnedAt: new Date(1) },
      { id: 'b', name: 'Project B', pinnedAt: new Date(2) },
    ];
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    const rows = screen.getAllByTestId('project-row');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Project B',
      'Project A',
      'Unpinned project',
    ]);
    expect(rows[0].querySelector('svg.lucide-pin')).toHaveAttribute(
      'stroke',
      cssVar.colorTextDescription,
    );
    expect(rows[2].querySelector('svg.lucide-pin')).toBeNull();
    expect(rows[0]).toHaveAccessibleDescription('Pinned');
    expect(rows[2]).not.toHaveAccessibleDescription();

    fireEvent.pointerEnter(rows[0]);
    fireEvent.click(screen.getByRole('button', { name: 'list.moreActions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'actions.unpin' }));
    expect(updateProject).toHaveBeenCalledWith('b', { pinned: false });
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
  it('renders a configured project icon in the sidebar', () => {
    projectAvatar.value =
      'data:image/svg+xml,' +
      encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" stroke="#ef4444"/>');
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.getByRole('img', { name: 'Project A' })).toHaveAttribute(
      'src',
      projectAvatar.value,
    );
  });

  it('exposes project actions separately from the project toggle when its chat is open', () => {
    render(
      <MemoryRouter initialEntries={['/?project=a&chat=regular']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    const row = screen.getAllByTestId('project-row')[0];
    expect(row).toHaveAttribute('data-variant', 'borderless');
    expect(row.querySelector('svg')).toHaveAttribute('stroke', cssVar.colorText);
    expect(screen.getByText('Project A').closest<HTMLElement>('.lobe-text')?.style.color).toBe(
      cssVar.colorText,
    );
    expect(screen.getAllByTestId('project-row')[1].querySelector('svg')).toHaveAttribute(
      'stroke',
      cssVar.colorTextDescription,
    );
    fireEvent.pointerEnter(row);
    const actions = screen.getByRole('button', { name: 'list.moreActions' });
    expect(row).not.toContainElement(actions);
    fireEvent.click(actions);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens a small menu first and opens settings only after selecting it', async () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.pointerEnter(screen.getAllByTestId('project-row')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'list.moreActions' }));
    const settingsItem = await screen.findByRole('menuitem', { name: 'settings.title' });
    expect(settings).not.toHaveBeenCalled();
    expect(screen.queryByRole('menuitem', { name: 'rename.action' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'list.deleteAction' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: /favorite/i })).not.toBeInTheDocument();
    fireEvent.click(settingsItem);
    expect(settings).toHaveBeenCalledWith('a');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.queryByTestId('project-chat')).toBeNull();
  });

  it('copies a direct link to the project without navigating', async () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.pointerEnter(screen.getAllByTestId('project-row')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'list.moreActions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'list.copyLink' }));
    expect(copyToClipboard).toHaveBeenCalledWith('https://evidentia.example/?project=a');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('asks for confirmation before deleting and leaves the selected project only after success', async () => {
    render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.pointerEnter(screen.getAllByTestId('project-row')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'list.moreActions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'list.deleteAction' }));
    expect(confirmDelete).toHaveBeenCalledWith(
      expect.objectContaining({ project: { id: 'a', name: 'Project A' } }),
    );
    expect(deleteProject).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    await confirmDelete.mock.calls[0][0].onConfirm();
    expect(deleteProject).toHaveBeenCalledWith('a');
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('keeps the selected project open if deleting fails', async () => {
    deleteProject.mockRejectedValueOnce(new Error('network'));
    render(
      <MemoryRouter initialEntries={['/?project=a']}>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.pointerEnter(screen.getAllByTestId('project-row')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'list.moreActions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'list.deleteAction' }));
    await expect(confirmDelete.mock.calls[0][0].onConfirm()).rejects.toThrow('network');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('defers both actions until the project row is hovered or focused', () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: 'list.moreActions' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'actions.addNewTopicInProject' })).toBeNull();
    fireEvent.focus(screen.getAllByTestId('project-row')[0]);
    expect(screen.getByRole('button', { name: 'list.moreActions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'actions.addNewTopicInProject' })).toBeTruthy();
  });

  it('opens a new project draft without collapsing the project or creating a topic', () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.pointerEnter(screen.getAllByTestId('project-row')[0]);
    const newChat = screen.getByRole('button', { name: 'actions.addNewTopicInProject' });
    fireEvent.click(newChat);
    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/?project=a');
    expect(screen.getAllByTestId('project-chat')).toHaveLength(2);
    fireEvent.click(newChat);
    expect(screen.getAllByTestId('project-chat')).toHaveLength(2);
  });

  it('toggles by clicking the heading while keeping create independent', () => {
    render(
      <MemoryRouter>
        <LegalProjects />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Project', { selector: 'span' }));
    expect(screen.getByText('Project A')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'New project' }));
    expect(screen.getByText('Project A')).not.toBeVisible();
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
