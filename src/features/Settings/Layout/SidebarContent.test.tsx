import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import { SidebarContent } from './SidebarContent';

vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
}));
vi.mock('@/features/NavPanel/ToggleLeftPanelButton', () => ({
  ToggleLeftPanelButton: () => <button>Close sidebar</button>,
}));
vi.mock('@/hooks/useNavLayout', () => ({
  useNavLayout: () => ({ topNavItems: [{ key: 'home', title: 'New chat', url: '/' }] }),
}));
vi.mock('./Body', () => ({ Body: () => <div>Settings categories</div> }));

it('links to the personal home from the settings header and keeps the sidebar controls', () => {
  render(
    <MemoryRouter initialEntries={['/settings/profile']}>
      <Routes>
        <Route element={<SidebarContent />} path="/settings/profile" />
        <Route element={<h1>Home</h1>} path="/" />
      </Routes>
    </MemoryRouter>,
  );

  const back = screen.getByRole('link', { name: 'navigation.backToHome' });
  expect(back).toHaveAttribute('href', '/');
  expect(screen.queryByRole('link', { name: 'Evidentia' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'New chat' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close sidebar' })).toBeVisible();
  expect(screen.getByText('Settings categories')).toBeVisible();

  fireEvent.click(back);
  expect(screen.getByRole('heading', { name: 'Home' })).toBeVisible();
});
