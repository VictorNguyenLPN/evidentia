import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { SidebarContent } from './SidebarContent';

vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => undefined,
}));
vi.mock('@/features/NavPanel/ToggleLeftPanelButton', () => ({
  ToggleLeftPanelButton: () => <button>Close sidebar</button>,
}));
vi.mock('@/hooks/useNavLayout', () => ({
  useNavLayout: () => ({ topNavItems: [{ key: 'home', title: 'New chat', url: '/' }] }),
}));
vi.mock('./Body', () => ({ Body: () => <div>Settings categories</div> }));

it('shows the shared brand and keeps the settings navigation without the new chat link', () => {
  render(
    <MemoryRouter initialEntries={['/settings/profile']}>
      <SidebarContent />
    </MemoryRouter>,
  );

  expect(screen.getByRole('link', { name: 'Evidentia' })).toHaveAttribute('href', '/');
  expect(screen.queryByRole('link', { name: 'New chat' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Close sidebar' })).toBeVisible();
  expect(screen.getByText('Settings categories')).toBeVisible();
});
