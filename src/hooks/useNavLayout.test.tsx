import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useNavLayout } from './useNavLayout';

vi.mock('@/config/routes', () => ({ getRouteById: (id: string) => ({ icon: () => id }) }));
vi.mock('@/store/serverConfig', () => ({
  featureFlagsSelectors: 'featureFlags',
  useServerConfigStore: () => ({ hideGitHub: true }),
}));

it('always exposes only legal chat and documents without a product flag', () => {
  const { result } = renderHook(() => useNavLayout());
  expect(result.current.topNavItems.map((item) => item.key)).toEqual(['home', 'resource']);
  expect(result.current.bottomMenuItems).toEqual([]);
  expect(result.current.footer.showSettingsEntry).toBe(true);
});
