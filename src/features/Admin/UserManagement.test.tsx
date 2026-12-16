import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';

import { UserManagement } from './UserManagement';

vi.mock('@/components/DocumentList', () => ({ DocumentList: () => null }));
vi.mock('@/store/admin/action', () => ({ adminActions: { useFetchUsers: () => ({}) } }));
vi.mock('@/store/admin/store', () => ({
  selectAdminUserPage: vi.fn(),
  useAdminStore: vi.fn(),
}));

it('clears only the selected filter when its All option is chosen', async () => {
  const user = userEvent.setup();
  const router = createMemoryRouter(
    [
      {
        children: [{ element: <UserManagement />, path: '/users' }],
        element: <Outlet context="test-admin" />,
      },
    ],
    { initialEntries: ['/users?role=admin&state=active'] },
  );
  render(<RouterProvider router={router} />);

  const role = screen.getByRole('combobox', { name: 'admin.columns.role' });
  await user.click(role);
  await user.click(await screen.findByRole('option', { name: 'visibilityFilter.all' }));

  expect(router.state.location.search).toBe('?state=active');
  expect(role).toHaveTextContent('visibilityFilter.all');
});
