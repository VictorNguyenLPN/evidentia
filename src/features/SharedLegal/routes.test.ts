import { matchRoutes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { desktopRoutes } from '@/spa/router/desktopRouter.config';
import { mobileRoutes } from '@/spa/router/mobileRouter.config';

describe.each([
  ['desktop', desktopRoutes],
  ['mobile', mobileRoutes],
] as const)('%s library navigation', (_, routes) => {
  it.each([
    ['/public', 'public/:lawId?', {}],
    ['/public/law-1', 'public/:lawId?', { lawId: 'law-1' }],
    ['/team/public/law-1', 'public/:lawId?', { lawId: 'law-1', workspaceSlug: 'team' }],
    ['/private', 'private', {}],
    ['/team/private', 'private', { workspaceSlug: 'team' }],
  ])('mounts %s outside the resource subtree', (pathname, pattern, params) => {
    const matches = matchRoutes(routes, pathname);

    expect(matches?.at(-1)?.route.path).toBe(pattern);
    expect(matches?.at(-1)?.params).toEqual(params);
    expect(matches?.some(({ route }) => route.path === 'resource')).toBe(false);
  });
});
