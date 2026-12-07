import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ResourceHomeDashboard } from '../../Home';
import { Header } from './index';

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), setMode: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const labels: Record<string, string> = {
        'actions.addNewTopic': 'Start New Topic',
        'docs.section.overview': 'Overview',
      };
      return labels[key] ?? key;
    },
  }),
}));
vi.mock('@/business/client/features/ResourceCategories', () => ({
  useBusinessResourceCategories: () => [],
}));
vi.mock('@/business/client/hooks/useActiveWorkspaceId', () => ({
  useActiveWorkspaceId: () => 'workspace-a',
}));
vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
}));
vi.mock('@/features/Workspace/useWorkspaceAwareNavigate', () => ({
  useWorkspaceAwareNavigate: () => mocks.navigate,
}));
vi.mock('@/hooks/useActiveLocation', () => ({
  useActiveLocation: () => ({ pathname: '/team/resource' }),
}));
vi.mock('@/hooks/useActiveTabKey', () => ({ useActiveTabKey: () => 'resource' }));
vi.mock('@/hooks/useNavLayout', () => ({
  useNavLayout: () => ({
    topNavItems: [{ key: 'home', title: 'Start New Topic', url: '/' }],
  }),
}));
vi.mock('@/store/serverConfig', () => ({
  serverConfigSelectors: { enableBusinessFeatures: () => false },
  useServerConfigStore: () => false,
}));
vi.mock('@/features/ResourceManager/store', () => ({
  useResourceManagerStore: () => mocks.setMode,
}));
vi.mock('@/features/NavPanel/components/NavItem', () => ({
  NavItem: ({ title }: { title: string }) => <span>{title}</span>,
}));
vi.mock('@/features/HomeSidebar/Header/components/User', () => ({
  User: () => <button>Account menu</button>,
}));
vi.mock('@/features/NavPanel/SideBarHeaderLayout', () => ({
  SideBarHeaderLayout: ({
    left,
    right,
    breadcrumb,
    showBack,
  }: {
    left?: ReactNode;
    right?: ReactNode;
    breadcrumb?: { title: string }[];
    showBack?: boolean;
  }) => (
    <header>
      {showBack !== false && <a href="/">Home</a>}
      {breadcrumb?.map(({ title }) => (
        <span key={title}>{title}</span>
      ))}
      {left}
      {right}
    </header>
  ),
}));
vi.mock('@/features/ResourceManager/components/ResourceModeToggle', () => ({
  ResourceModeToggle: () => <button>Resource mode</button>,
}));
vi.mock('@/features/NavHeader', () => ({
  NavHeader: ({ left }: { left: ReactNode }) => <h1>{left}</h1>,
}));
vi.mock('@/features/ResourceManager/components/Header/AddButton', () => ({
  AddButton: () => null,
}));
vi.mock('@/store/home', () => ({ useHomeStore: () => vi.fn() }));
vi.mock('../../Home/HomeList', () => ({ HomeList: () => null }));
vi.mock('../../Home/QuickActions', () => ({ QuickActions: () => null }));

beforeEach(() => vi.clearAllMocks());

describe('resource sidebar navigation', () => {
  it('shows the shared account trigger instead of the Home / Library breadcrumb', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Account menu' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Resource mode' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Home' })).toBeNull();
    expect(screen.queryByText('tab.resource')).toBeNull();
  });

  it('starts with a new-topic link in the current workspace', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    const firstLink = screen.getAllByRole('link')[0];
    expect(firstLink).toHaveTextContent('Start New Topic');
    expect(firstLink).toHaveAttribute('href', '/team/');
    fireEvent.click(firstLink);
    expect(mocks.navigate).toHaveBeenCalledWith('/');
    expect(mocks.setMode).not.toHaveBeenCalled();
  });

  it('does not expose a Works navigation button', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('link', { name: 'docs.section.works' })).toBeNull();
    expect(
      screen.getAllByRole('link').some((link) => link.getAttribute('href')?.includes('/works')),
    ).toBe(false);
  });

  it('names the resource landing page Overview in both navigation and content', () => {
    render(
      <MemoryRouter>
        <Header />
        <ResourceHomeDashboard />
      </MemoryRouter>,
    );
    const overview = screen.getByRole('link', { name: 'Overview' });
    expect(overview).toHaveAttribute('href', '/team/resource');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Overview');
    fireEvent.click(overview);
    expect(mocks.setMode).toHaveBeenCalledWith('explorer');
    expect(mocks.navigate).toHaveBeenCalledWith('/resource');
  });
});
