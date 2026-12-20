import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { Body } from './index';

vi.mock('../Search', () => ({ SidebarSearchButton: () => <button>Search</button> }));

vi.mock('@/features/LegalChat/Conversations', () => ({
  LegalConversations: () => <div>Legal conversations</div>,
}));
vi.mock('@/hooks/useNavLayout', () => ({
  useNavLayout: () => ({
    topNavItems: [
      { key: 'home', title: 'New chat', url: '/' },
      { key: 'public-documents', title: 'Law', url: '/public-documents' },
      { key: 'spaces', title: 'Space', url: '/spaces' },
    ],
  }),
}));
vi.mock('@/hooks/useActiveTabKey', () => ({ useActiveTabKey: () => 'spaces' }));
vi.mock('@/features/Workspace/WorkspaceLink', () => ({
  WorkspaceLink: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock('@/features/NavPanel/components/NavItem', () => ({
  NavItem: ({ active, title }: { active: boolean; title: string }) => (
    <span data-active={active}>{title}</span>
  ),
}));

it('renders Search immediately after Space alongside legal conversations', () => {
  render(
    <MemoryRouter>
      <Body />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Law' })).toHaveAttribute('href', '/public-documents');
  const space = screen.getByRole('link', { name: 'Space' });
  expect(space.nextElementSibling).toBe(screen.getByRole('button', { name: 'Search' }));
  expect(space).toHaveAttribute('href', '/spaces');
  expect(screen.getByText('Space')).toHaveAttribute('data-active', 'true');
  expect(screen.getByText('Legal conversations')).toBeInTheDocument();
});
