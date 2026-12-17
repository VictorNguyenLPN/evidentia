import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

import type * as AuthClient from '@/libs/better-auth/authClient';

import { useNavLayout } from './useNavLayout';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const useSession = vi.hoisted(() => vi.fn());
const adminUrl = vi.hoisted(() => vi.fn());
vi.mock('@/libs/better-auth/authClient', async (importOriginal) => ({
  ...(await importOriginal<typeof AuthClient>()),
  useSession,
}));

vi.mock('@/store/serverConfig', () => ({
  featureFlagsSelectors: 'featureFlags',
  useServerConfigStore: (
    selector: string | ((state: { serverConfig: { adminUrl?: string } }) => unknown),
  ) =>
    typeof selector === 'function'
      ? selector({ serverConfig: { adminUrl: adminUrl() } })
      : { hideGitHub: true },
}));

beforeEach(() => {
  useSession.mockReturnValue({ data: null });
  adminUrl.mockReturnValue('https://admin.example.com');
});

it('exposes legal chat and both libraries without a product flag', () => {
  const { result } = renderHook(() => useNavLayout());
  expect(result.current.topNavItems).toMatchObject([
    { key: 'home', title: 'management.actions.newChat', url: '/' },
    { key: 'public-documents', title: 'navigation.law', url: '/public-documents' },
    { key: 'spaces', title: 'navigation.space', url: '/spaces' },
  ]);
  expect(result.current.bottomMenuItems).toEqual([]);
  expect(result.current.footer.showSettingsEntry).toBe(true);
});

it.each(['admin', 'user,admin'])('includes the admin link for role %s', (role) => {
  useSession.mockReturnValue({ data: { user: { role } } });
  const { result } = renderHook(() => useNavLayout());
  expect(result.current.topNavItems).toContainEqual(
    expect.objectContaining({
      key: 'admin',
      title: 'admin.title',
      url: 'https://admin.example.com',
    }),
  );
});

it('omits the admin link when the deployment has no Admin origin', () => {
  adminUrl.mockReturnValue(undefined);
  useSession.mockReturnValue({ data: { user: { role: 'admin' } } });
  const { result } = renderHook(() => useNavLayout());
  expect(result.current.topNavItems.some(({ key }) => key === 'admin')).toBe(false);
});

it.each(['user', 'workspace-admin', null])('omits the admin link for role %s', (role) => {
  useSession.mockReturnValue({ data: { user: { role } } });
  const { result } = renderHook(() => useNavLayout());
  expect(result.current.topNavItems.some(({ key }) => key === 'admin')).toBe(false);
});
