import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { Body } from './index';

vi.mock('@/features/LegalChat/Conversations', () => ({
  LegalConversations: () => <div>Legal conversations</div>,
}));
vi.mock('@/hooks/useNavLayout', () => ({
  useNavLayout: () => ({
    topNavItems: [
      { key: 'home', title: 'New chat', url: '/' },
      { key: 'public', title: 'Public Laws', url: '/public' },
      { key: 'private', title: 'My documents', url: '/private' },
    ],
  }),
}));
vi.mock('@/hooks/useActiveTabKey', () => ({ useActiveTabKey: () => 'public' }));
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

it('renders Public Laws and My documents as separate links alongside legal conversations', () => {
  render(
    <MemoryRouter>
      <Body />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Public Laws' })).toHaveAttribute('href', '/public');
  expect(screen.getByRole('link', { name: 'My documents' })).toHaveAttribute('href', '/private');
  expect(screen.getByText('Public Laws')).toHaveAttribute('data-active', 'true');
  expect(screen.getByText('Legal conversations')).toBeInTheDocument();
});
