import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { Header } from './index';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const labels: Record<string, string> = {
        'navigation.backToHome': 'Back to home',
        'navigation.law': 'Law',
        'navigation.space': 'Space',
      };
      return labels[key] ?? key;
    },
  }),
}));
vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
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
    expect(firstRow).toContainElement(screen.getByRole('button', { name: 'Resource mode' }));
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
  });

  it('starts with a back-to-home link that opens the current workspace home', () => {
    render(
      <MemoryRouter initialEntries={['/team/resource/page']}>
        <Routes>
          <Route element={<Header />} path="/team/resource/page" />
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

  it('links to Law in the current workspace and Space in the personal scope', () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Law' })).toHaveAttribute(
      'href',
      '/team/public-documents',
    );
    expect(screen.getByRole('link', { name: 'Space' })).toHaveAttribute('href', '/spaces');
  });
});
