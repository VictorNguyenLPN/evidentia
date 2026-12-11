import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { Header } from './index';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const labels: Record<string, string> = {
        'navigation.backToHome': 'Back to home',
        'navigation.privateLibrary': 'My documents',
        'navigation.resourceOverview': 'Overview',
        'navigation.sharedLegal': 'Laws',
      };
      return labels[key] ?? key;
    },
  }),
}));
vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
}));
vi.mock('@/hooks/useActiveLocation', () => ({
  useActiveLocation: () => ({ pathname: '/team/resource/public/law-1' }),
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
    expect(screen.queryByRole('button', { name: 'Resource mode' })).toBeNull();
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
  });

  it('links to the three library pages and keeps account documents out of the workspace scope', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/team/',
      '/resource',
      '/team/resource/public',
      '/resource/private',
    ]);
    expect(screen.getByRole('link', { name: 'Laws' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'My documents' })).toHaveAttribute(
      'href',
      '/resource/private',
    );
  });
});
