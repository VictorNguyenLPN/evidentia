import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { MobileNavDrawerContext } from '@/features/NavPanel/MobileDrawerContext';

import { WorkspaceLink, type WorkspaceLinkProps } from './WorkspaceLink';

vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
}));

const Location = () => <output>{useLocation().pathname}</output>;

const renderLink = (props: Partial<WorkspaceLinkProps> = {}) => {
  const closeDrawer = vi.fn();
  render(
    <MemoryRouter initialEntries={['/team']}>
      <MobileNavDrawerContext value={closeDrawer}>
        <WorkspaceLink to="/resource" {...props}>
          Library
        </WorkspaceLink>
      </MobileNavDrawerContext>
      <Location />
    </MemoryRouter>,
  );
  return closeDrawer;
};

describe('WorkspaceLink in the mobile navigation drawer', () => {
  it('closes the drawer when navigating within the workspace', () => {
    const closeDrawer = renderLink();

    fireEvent.click(screen.getByRole('link', { name: 'Library' }));

    expect(closeDrawer).toHaveBeenCalledOnce();
    expect(screen.getByText('/team/resource')).toBeVisible();
  });

  it('leaves the drawer open if the click is cancelled', () => {
    const closeDrawer = renderLink({ onClick: (event) => event.preventDefault() });

    fireEvent.click(screen.getByRole('link', { name: 'Library' }));

    expect(closeDrawer).not.toHaveBeenCalled();
    expect(screen.getByText('/team')).toBeVisible();
  });
});
