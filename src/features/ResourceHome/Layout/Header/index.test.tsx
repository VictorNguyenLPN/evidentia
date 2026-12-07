import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ResourceHomeDashboard } from '../../Home';
import { Header } from './index';

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), setMode: vi.fn() }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const labels: Record<string, string> = {
        'docs.section.overview': 'Overview',
        'navigation.backToHome': 'Back to home',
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
vi.mock('@/features/NavPanel/ToggleLeftPanelButton', () => ({
  ToggleLeftPanelButton: () => <button>Toggle sidebar</button>,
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
  it('puts Back to home in the first row alongside the sidebar and resource controls', () => {
    const { container } = render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    const firstRow = container.firstElementChild;
    expect(firstRow).toContainElement(screen.getByRole('link', { name: 'Back to home' }));
    expect(firstRow).toContainElement(screen.getByRole('button', { name: 'Toggle sidebar' }));
    expect(firstRow).toContainElement(screen.getByRole('button', { name: 'Resource mode' }));
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
  });

  it('starts with a back-to-home link that opens the current workspace home', () => {
    render(
      <MemoryRouter initialEntries={['/team/resource']}>
        <Routes>
          <Route element={<Header />} path="/team/resource" />
          <Route element={<h1>Workspace home</h1>} path="/team/" />
        </Routes>
      </MemoryRouter>,
    );
    const firstLink = screen.getAllByRole('link')[0];
    expect(firstLink).toHaveAccessibleName('Back to home');
    expect(firstLink).toHaveAttribute('href', '/team/');
    fireEvent.click(firstLink);
    expect(screen.getByRole('heading', { name: 'Workspace home' })).toBeVisible();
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
