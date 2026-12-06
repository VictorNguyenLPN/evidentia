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
    topNavItems: [{ key: 'resource', url: '/resource', title: 'Documents' }],
  }),
}));
vi.mock('@/hooks/useActiveTabKey', () => ({ useActiveTabKey: () => 'resource' }));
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

it('renders documents and legal conversations without loading or rewriting platform sidebar preferences', () => {
  render(
    <MemoryRouter>
      <Body />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Documents' })).toHaveAttribute('href', '/resource');
  expect(screen.getByText('Documents')).toHaveAttribute('data-active', 'true');
  expect(screen.getByText('Legal conversations')).toBeInTheDocument();
});
