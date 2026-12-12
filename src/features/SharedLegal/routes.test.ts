import { render, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { createMemoryRouter, matchRoutes, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import { desktopRoutes } from '@/spa/router/desktopRouter.config';
import { legalLibraryRoutes } from '@/spa/router/legalLibraryRoutes';
import { mobileRoutes } from '@/spa/router/mobileRouter.config';

describe.each([
  ['desktop', desktopRoutes],
  ['mobile', mobileRoutes],
] as const)('%s library navigation', (_, routes) => {
  it.each([
    ['/laws', 'laws/:lawId?', {}],
    ['/laws/law-1', 'laws/:lawId?', { lawId: 'law-1' }],
    ['/team/laws/law-1', 'laws/:lawId?', { lawId: 'law-1', workspaceSlug: 'team' }],
    ['/private', 'private', {}],
    ['/team/private', 'private', { workspaceSlug: 'team' }],
  ])('mounts %s outside the resource subtree', (pathname, pattern, params) => {
    const matches = matchRoutes(routes, pathname);

    expect(matches?.at(-1)?.route.path).toBe(pattern);
    expect(matches?.at(-1)?.params).toEqual(params);
    expect(matches?.some(({ route }) => route.path === 'resource')).toBe(false);
  });
});

it.each([
  ['/public?view=list', '/laws?view=list'],
  ['/team/public/law-1?q=tax#article', '/team/laws/law-1?q=tax#article'],
])('redirects legacy bookmark %s', async (url, destination) => {
  const routes = legalLibraryRoutes.map((route) =>
    route.path === 'laws/:lawId?' ? { ...route, element: null } : route,
  );
  const router = createMemoryRouter([...routes, { children: routes, path: ':workspaceSlug' }], {
    initialEntries: [url],
  });
  render(createElement(RouterProvider, { router }));

  await waitFor(() => {
    const { hash, pathname, search } = router.state.location;
    expect(`${pathname}${search}${hash}`).toBe(destination);
  });
});
