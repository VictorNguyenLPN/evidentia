import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, matchRoutes, RouterProvider, useLocation } from 'react-router';
import { expect, it } from 'vitest';

import { FavoriteItem } from '@/features/HomeSidebar/Body/Favorites/FavoriteItem';

import { mainAreaMetaRoutes } from './desktopRouter.config';
import { LegacyDocumentRedirect } from './LegacyDocumentRedirect';

const Address = () => {
  const { pathname, search, hash } = useLocation();
  return <output>{pathname + search + hash}</output>;
};

it('opens a stored page favorite and returns to its original list', async () => {
  const favorite = {
    icon: null,
    id: 'favorite-1',
    path: '/resource/page/aiBZ4owkrHldSP28',
    targetId: 'docs_aiBZ4owkrHldSP28',
    title: 'Saved page',
    type: 'page',
  } as const;
  const router = createMemoryRouter([
    { path: '/', element: <FavoriteItem item={favorite} /> },
    { path: '/spaces', element: <Address /> },
  ]);
  render(<RouterProvider router={router} />);
  const link = screen.getByRole('link', { name: /Saved page/ });
  expect(link).toHaveAttribute('href', '/spaces?item=docs_aiBZ4owkrHldSP28');
  fireEvent.click(link);
  expect(await screen.findByText('/spaces?item=docs_aiBZ4owkrHldSP28')).toBeTruthy();
  await act(() => router.navigate(-1));
  expect(screen.getByRole('link', { name: /Saved page/ })).toBeTruthy();
});

it('replaces a bookmarked page URL in its workspace and preserves browser Back', async () => {
  const router = createMemoryRouter(
    [
      { path: '/', element: <Address /> },
      { path: '/:workspaceSlug/resource/*', element: <LegacyDocumentRedirect /> },
      { path: '/:workspaceSlug/spaces/pages/:id', element: <Address /> },
    ],
    { initialEntries: ['/', '/acme/resource/page/docs_2?view=list#row'] },
  );
  render(<RouterProvider router={router} />);
  expect(await screen.findByText('/acme/spaces/pages/docs_2?view=list#row')).toBeTruthy();
  await act(() => router.navigate(-1));
  expect(screen.getByText('/')).toBeTruthy();
});

it('resolves the Web settings index under each selected workspace', async () => {
  const index = matchRoutes(mainAreaMetaRoutes, '/alpha/settings')?.at(-1)?.route;
  expect(index?.index).toBe(true);
  const router = createMemoryRouter(
    [
      {
        path: '/:workspaceSlug/settings',
        children: [
          { index: true, element: index?.element },
          { path: 'profile', element: <Address /> },
        ],
      },
    ],
    { initialEntries: ['/alpha/settings'] },
  );
  render(<RouterProvider router={router} />);
  expect(await screen.findByText('/alpha/settings/profile')).toBeTruthy();
  await act(() => router.navigate('/beta/settings'));
  await waitFor(() => expect(screen.getByText('/beta/settings/profile')).toBeTruthy());
});
