import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import { MobileNavDrawerContext } from '@/features/NavPanel/MobileDrawerContext';
import { useActiveLocation } from '@/hooks/useActiveLocation';

import { Header } from './index';

vi.mock('@/business/client/hooks/useActiveWorkspaceSlug', () => ({
  useActiveWorkspaceSlug: () => 'team',
}));
vi.mock('@/features/HomeSidebar/Header/components/User', () => ({
  User: () => <button>Account menu</button>,
}));
vi.mock('@/features/NavPanel/ToggleLeftPanelButton', () => ({
  ToggleLeftPanelButton: () => <button>Close sidebar</button>,
}));
vi.mock('@/hooks/useNavLayout', () => ({
  useNavLayout: () => ({
    topNavItems: [{ key: 'home', title: 'New chat', url: '/' }],
  }),
}));

it('opens the personal home from the brand link and closes the mobile drawer', () => {
  const closeDrawer = vi.fn();
  render(
    <MemoryRouter initialEntries={['/team/public-documents']}>
      <MobileNavDrawerContext value={closeDrawer}>
        <Header />
      </MobileNavDrawerContext>
      <Routes>
        <Route element={<p>Personal home</p>} path="/" />
        <Route path="*" />
      </Routes>
    </MemoryRouter>,
  );

  const brand = screen.getByRole('link', { name: 'Evidentia' });
  expect(brand).toHaveAttribute('href', '/');
  expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();

  fireEvent.click(brand);

  expect(screen.getByText('Personal home')).toBeInTheDocument();
  expect(closeDrawer).toHaveBeenCalledOnce();
});

it('closes the mobile drawer when starting a clean chat in the active workspace', () => {
  const closeDrawer = vi.fn();
  const CurrentPath = () => {
    const { pathname, search } = useActiveLocation();
    return <p>{pathname + search}</p>;
  };

  render(
    <MemoryRouter initialEntries={['/team?chat=existing']}>
      <MobileNavDrawerContext value={closeDrawer}>
        <Header />
      </MobileNavDrawerContext>
      <CurrentPath />
    </MemoryRouter>,
  );

  const newChat = screen.getByRole('link', { name: 'New chat' });
  expect(newChat).not.toHaveAttribute('aria-current', 'page');
  fireEvent.click(newChat);
  expect(screen.getByText('/team/')).toBeInTheDocument();
  expect(closeDrawer).toHaveBeenCalledOnce();
  expect(newChat).toHaveAttribute('aria-current', 'page');
});
