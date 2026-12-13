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
    ['/public-documents', 'public-documents/:lawId?', {}],
    ['/public-documents/law-1', 'public-documents/:lawId?', { lawId: 'law-1' }],
    [
      '/team/public-documents/law-1',
      'public-documents/:lawId?',
      { lawId: 'law-1', workspaceSlug: 'team' },
    ],
    ['/spaces', 'spaces', {}],
    ['/team/spaces', 'spaces', { workspaceSlug: 'team' }],
  ])('mounts %s outside the resource subtree', (pathname, pattern, params) => {
    const matches = matchRoutes(routes, pathname);

    expect(matches?.at(-1)?.route.path).toBe(pattern);
    expect(matches?.at(-1)?.params).toEqual(params);
    expect(matches?.some(({ route }) => route.path === 'resource')).toBe(false);
  });
});

it.each([
  ['/public?view=list', '/public-documents?view=list'],
  ['/team/public/law-1?q=tax#article', '/team/public-documents/law-1?q=tax#article'],
  ['/laws/law-1?q=tax#article', '/public-documents/law-1?q=tax#article'],
  ['/team/laws/law-1?q=tax#article', '/team/public-documents/law-1?q=tax#article'],
  ['/private?item=file-1#preview', '/spaces?item=file-1#preview'],
  ['/team/private?item=file-1#preview', '/spaces?item=file-1#preview'],
])('redirects legacy bookmark %s', async (url, destination) => {
  const routes = legalLibraryRoutes.map((route) =>
    route.handle?.legacyRedirect ? route : { ...route, element: null },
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
