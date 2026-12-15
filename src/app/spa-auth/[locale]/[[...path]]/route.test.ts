/**
 * @vitest-environment node
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ADMIN_DEV_ORIGIN } from '@/const/adminPaths';
import * as spaHtml from '@/libs/spaHtml';

import type { GET } from './route';

const { fetchViteDevTemplate } = spaHtml;

vi.mock('@/config/featureFlags', () => ({ getServerFeatureFlagsValue: () => ({}) }));
vi.mock('@/envs/app', () => ({ appEnv: {} }));
vi.mock('@/envs/auth', () => ({ authEnv: {} }));
vi.mock('@/libs/spaHtml', async (importOriginal) => ({
  ...(await importOriginal<typeof spaHtml>()),
  fetchViteDevTemplate: vi.fn(),
}));
vi.mock('@/server/globalConfig/getServerAuthConfig', () => ({
  getServerAuthConfig: () => ({}),
}));
vi.mock('./seoMeta', () => ({ buildSeoMeta: async () => '' }));

describe('development auth shell', () => {
  let get: typeof GET;

  beforeAll(async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ADMIN_URL', '');
    vi.stubEnv('APP_URL', 'http://localhost:3010');
    ({ GET: get } = await import('./route'));
  });

  afterAll(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.mocked(fetchViteDevTemplate).mockReset().mockResolvedValue('<html>Sign in</html>');
  });

  const signIn = (origin: string) =>
    get(new Request(`${origin}/signin`, { headers: { host: new URL(origin).host } }), {
      params: Promise.resolve({ locale: 'en-US', path: ['signin'] }),
    });

  it('loads the shared sign-in page from Admin Vite on the Admin host', async () => {
    expect((await signIn(ADMIN_DEV_ORIGIN)).status).toBe(200);
    expect(fetchViteDevTemplate).toHaveBeenCalledWith(
      '/index.auth.html',
      ADMIN_DEV_ORIGIN,
      expect.any(AbortSignal),
    );
  });

  it('uses the default Web Vite for sign-in on the main host', async () => {
    expect((await signIn('http://localhost:3010')).status).toBe(200);
    expect(fetchViteDevTemplate).toHaveBeenCalledWith('/index.auth.html');
  });

  it.each([ADMIN_DEV_ORIGIN, 'http://localhost:3010'])(
    'returns a recovery message instead of throwing a fetch timeout on %s',
    async (origin) => {
      vi.mocked(fetchViteDevTemplate).mockRejectedValue(
        new DOMException('Vite template timed out', 'TimeoutError'),
      );
      const response = await signIn(origin);

      expect(response.status).toBe(503);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.text()).toContain('Reload to try again.');
    },
  );
});
