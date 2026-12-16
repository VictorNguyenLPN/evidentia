import { matchRoutes } from 'react-router';
import { describe, expect, it } from 'vitest';

import { isAdminPagePath } from '@/const/adminPaths';

import { adminRoutes } from './routes';

describe('Admin routes', () => {
  it.each(['/', '/users', '/provider', '/service-model', '/database', '/operations', '/audit-log'])(
    'renders %s under the Admin session layout',
    (path) => {
      const matches = matchRoutes(adminRoutes, path);
      expect(matches?.[0].route.path).toBe('/');
      expect(matches).toHaveLength(2);
      expect(isAdminPagePath(path)).toBe(true);
    },
  );

  it('retains provider deep links', () => {
    const detail = matchRoutes(adminRoutes, '/provider/openai')?.at(-1);
    expect(detail?.params.providerId).toBe('openai');
  });
});
