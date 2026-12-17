/**
 * @vitest-environment node
 */
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { config as proxyConfig } from '@/proxy';

import { createRouteMatcher } from './createRouteMatcher';
import { defineConfig } from './defineConfig';

vi.mock('@/auth', () => ({
  auth: { api: { getSession: vi.fn().mockResolvedValue({ user: { id: 'user-1' } }) } },
}));

const getAdminSession = vi.hoisted(() => vi.fn());
vi.mock('@/libs/better-auth/requestAuth', () => ({
  getRequestAuth: async () => ({ api: { getSession: getAdminSession } }),
}));

const { middleware } = defineConfig();

const run = async (url: string, userAgent?: string) => {
  const res = await middleware(
    new NextRequest(url, userAgent ? { headers: { 'user-agent': userAgent } } : undefined),
  );
  return res?.headers.get('x-middleware-rewrite');
};

const MOBILE_USER_AGENT =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';

describe('Admin hostname', () => {
  const adminOrigin = 'https://admin.example.com';
  const path = '/database?view=vector';
  const onAdminHost = () =>
    new NextRequest(`${adminOrigin}${path}`, {
      headers: { host: 'admin.example.com' },
    });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    getAdminSession.mockReset();
  });

  it('redirects web bookmarks to the configured host regardless of forwarded headers', async () => {
    vi.stubEnv('ADMIN_URL', adminOrigin);
    const response = await middleware(
      new NextRequest(`https://app.example.com/admin${path}`, {
        headers: { 'host': 'app.example.com', 'x-forwarded-host': 'admin.example.com' },
      }),
    );
    expect(response?.headers.get('location')).toBe(`${adminOrigin}${path}`);
    expect(getAdminSession).not.toHaveBeenCalled();
  });

  it('returns to the same Admin screen after sign-in', async () => {
    vi.stubEnv('ADMIN_URL', adminOrigin);
    getAdminSession.mockResolvedValue(null);
    const response = await middleware(onAdminHost());
    const redirect = new URL(response!.headers.get('location')!);
    expect(redirect.origin + redirect.pathname).toBe(`${adminOrigin}/signin`);
    expect(redirect.searchParams.get('callbackUrl')).toBe(`${adminOrigin}${path}`);
  });

  it('only serves the entry to a system administrator', async () => {
    vi.stubEnv('ADMIN_URL', adminOrigin);
    getAdminSession.mockResolvedValueOnce({ user: { role: 'user' } });
    expect((await middleware(onAdminHost()))?.status).toBe(403);

    getAdminSession.mockResolvedValueOnce({ user: { role: 'admin' } });
    const response = await middleware(onAdminHost());
    expect(response?.headers.get('x-middleware-rewrite')).toBe(
      `${adminOrigin}/_spa-admin/index.html`,
    );
    expect(response?.headers.get('cache-control')).toBe('no-store');
  });

  it('serves the Admin homepage only on its own host', async () => {
    vi.stubEnv('ADMIN_URL', adminOrigin);
    getAdminSession.mockResolvedValue({ user: { role: 'admin' } });
    const adminResponse = await middleware(
      new NextRequest(`${adminOrigin}/`, {
        headers: { host: 'admin.example.com' },
      }),
    );
    expect(adminResponse?.headers.get('x-middleware-rewrite')).toBe(
      `${adminOrigin}/_spa-admin/index.html`,
    );

    const appResponse = await middleware(
      new NextRequest('https://app.example.com/', {
        headers: { host: 'app.example.com' },
      }),
    );
    expect(new URL(appResponse!.headers.get('x-middleware-rewrite')!).pathname).toMatch(/^\/spa\//);
  });

  it('authenticates documents before requesting the Admin Vite entry in development', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ADMIN_URL', '');
    const origin = 'http://localhost:3014';
    const request = () =>
      new NextRequest(`${origin}/provider/openai?hl=vi-VN`, {
        headers: { host: 'localhost:3014' },
      });
    const fetchEntry = vi.fn(async () => new Response('<div id="root"></div>'));
    vi.stubGlobal('fetch', fetchEntry);

    getAdminSession.mockResolvedValueOnce(null);
    const guest = await middleware(request());
    const redirect = new URL(guest!.headers.get('location')!);
    expect(redirect.pathname).toBe('/signin');
    expect(redirect.searchParams.get('callbackUrl')).toBe(`${origin}/provider/openai?hl=vi-VN`);
    expect(redirect.searchParams.get('hl')).toBe('vi-VN');
    expect(fetchEntry).not.toHaveBeenCalled();

    getAdminSession.mockResolvedValueOnce({ user: { role: 'admin' } });
    const response = await middleware(request());
    expect(fetchEntry).toHaveBeenCalledWith(new URL(`${origin}/index.html`), expect.anything());
    expect(response?.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(await response?.text()).toBe('<div id="root"></div>');
  });

  it('gives admins a recovery message when the local renderer is unavailable', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('ADMIN_URL', '');
    getAdminSession.mockResolvedValue({ user: { role: 'admin' } });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('renderer unavailable')));
    const response = await middleware(
      new NextRequest('http://localhost:3014/', { headers: { host: 'localhost:3014' } }),
    );
    expect(response?.status).toBe(503);
    expect(await response?.text()).toContain('Reload to try again.');
  });

  it('rejects direct requests for the Admin entry file', async () => {
    const response = await middleware(new NextRequest(`${adminOrigin}/_spa-admin/index.html`));
    expect(response?.status).toBe(404);
  });
});

describe('defineConfig locale path-traversal hardening', () => {
  it('rewrites a normal locale into /spa-auth/<locale>', async () => {
    const rewrite = await run('http://localhost:3010/signin?hl=vi-VN');
    expect(new URL(rewrite!).pathname).toBe('/spa-auth/vi-VN/signin');
  });

  it('falls back to English without saving a removed locale', async () => {
    const response = await middleware(new NextRequest('http://localhost:3010/signin?hl=ja-JP'));
    expect(new URL(response!.headers.get('x-middleware-rewrite')!).pathname).toBe(
      '/spa-auth/en-US/signin',
    );
    expect(response?.headers.get('set-cookie')).toBeNull();
  });

  it('falls back to en-US for a traversal locale (plain)', async () => {
    const rewrite = await run('http://localhost:3010/signin?hl=../../api/dev/x');
    const { pathname } = new URL(rewrite!);
    expect(pathname.startsWith('/spa-auth/')).toBe(true);
    expect(pathname).toBe('/spa-auth/en-US/signin');
  });

  it('falls back to en-US for a traversal locale (percent-encoded)', async () => {
    const rewrite = await run('http://localhost:3010/signin?hl=..%2F..%2Fapi%2Fdev%2Fx');
    const { pathname } = new URL(rewrite!);
    expect(pathname.startsWith('/spa-auth/')).toBe(true);
    expect(pathname).toBe('/spa-auth/en-US/signin');
  });

  it('does not treat workspace slugs beginning with an auth route as auth SPA pages', async () => {
    const rewrite = await run(
      'http://localhost:3010/oauth-preview-e2e-20260716/settings/oauth-apps?hl=en-US',
    );
    expect(new URL(rewrite!).pathname).toMatch(
      /^\/spa\/[^/]+\/oauth-preview-e2e-20260716\/settings\/oauth-apps$/,
    );
  });
});

describe('defineConfig Web rewrite', () => {
  it.each(['file/some-token', 'file/some-token/download', 'document/some-token'])(
    'serves %s outside the SPA',
    async (path) => {
      const url = `http://localhost:3010/share/${path}`;
      expect(await run(url)).toBeNull();
    },
  );

  it('uses the Web shell for retired verify links', async () => {
    const mobileVerify = await run(
      'http://localhost:3010/verify/run-1?hl=en-US',
      MOBILE_USER_AGENT,
    );
    const desktopVerify = await run('http://localhost:3010/verify/run-1?hl=en-US');

    expect(new URL(mobileVerify!).pathname).toMatch(/^\/spa\/[^/]+\/verify\/run-1$/);
    expect(new URL(desktopVerify!).pathname).toMatch(/^\/spa\/[^/]+\/verify\/run-1$/);
  });

  it('keeps acceptance on the main SPA', async () => {
    const mobileAcceptance = await run(
      'http://localhost:3010/acceptance/acceptance-1?hl=en-US',
      MOBILE_USER_AGENT,
    );
    const desktopAcceptance = await run('http://localhost:3010/acceptance/acceptance-1?hl=en-US');

    expect(new URL(mobileAcceptance!).pathname).toMatch(/^\/spa\/[^/]+\/acceptance\/acceptance-1$/);
    expect(new URL(desktopAcceptance!).pathname).toMatch(
      /^\/spa\/[^/]+\/acceptance\/acceptance-1$/,
    );
  });

  it('keeps the agent documents index in the Main Mobile SPA', async () => {
    const detail = await run(
      'http://localhost:3010/agent/agt_1/docs/doc_1?hl=en-US',
      MOBILE_USER_AGENT,
    );
    const index = await run('http://localhost:3010/agent/agt_1/docs?hl=en-US', MOBILE_USER_AGENT);

    expect(new URL(detail!).pathname).toMatch(/^\/spa\/[^/]+\/agent\/agt_1\/docs\/doc_1$/);
    expect(new URL(index!).pathname).toMatch(/^\/spa\/[^/]+\/agent\/agt_1\/docs$/);
  });
});

describe('defineConfig Web paths', () => {
  it('uses the local Web shell for share paths', async () => {
    const mobileTopic = await run(
      'http://localhost:3010/share/t/topic-1?hl=en-US',
      MOBILE_USER_AGENT,
    );
    const desktopTopic = await run('http://localhost:3010/share/t/topic-1?hl=en-US');
    const desktopPage = await run('http://localhost:3010/share/page/docs_1?hl=en-US');
    const desktopArtifact = await run('http://localhost:3010/share/artifact/42?hl=en-US');

    expect(new URL(mobileTopic!).pathname).toMatch(/^\/spa\/[^/]+\/share\/t\/topic-1$/);
    expect(new URL(desktopTopic!).pathname).toMatch(/^\/spa\/[^/]+\/share\/t\/topic-1$/);
    expect(new URL(desktopPage!).pathname).toMatch(/^\/spa\/[^/]+\/share\/page\/docs_1$/);
    expect(new URL(desktopArtifact!).pathname).toMatch(/^\/spa\/[^/]+\/share\/artifact\/42$/);
  });

  it('leaves non-share paths that merely start with the prefix in the main SPA', async () => {
    const rewrite = await run('http://localhost:3010/shared-workspace/settings?hl=en-US');

    expect(new URL(rewrite!).pathname).toMatch(/^\/spa\/[^/]+\/shared-workspace\/settings$/);
  });
});

describe('OIDC protocol endpoints', () => {
  const callMiddleware = async (path: string) => {
    const { auth } = await import('@/auth');
    vi.mocked(auth.api.getSession).mockClear();
    const response = await middleware(new NextRequest(`http://localhost:3010${path}`));
    return { getSession: vi.mocked(auth.api.getSession), response };
  };

  it.each([
    '/oidc/.well-known/openid-configuration',
    '/oidc/jwks',
    '/oidc/me',
    '/oidc/acceptance/callback?error=invalid_target&state=s',
    '/oauth/connector/client-metadata.json',
    '/oidc/token/revocation',
    '/oidc/token/introspection',
  ])('serves %s without sending an unauthenticated client to sign-in', async (path) => {
    const { getSession, response } = await callMiddleware(path);

    expect(getSession).not.toHaveBeenCalled();
    expect(response?.headers.get('x-middleware-next')).toBe('1');
    expect(response?.headers.get('location')).toBeNull();
    expect(response?.headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('still gates the authorization endpoint on a session', async () => {
    const { getSession } = await callMiddleware('/oidc/auth?client_id=lca_1&response_type=code');

    expect(getSession).toHaveBeenCalled();
  });
});

describe('project deep links', () => {
  it.each(['/projects', '/project/environment-demo', '/project/environment-demo/tasks'])(
    'routes %s into the SPA on a direct request',
    async (path) => {
      expect(
        createRouteMatcher(proxyConfig.matcher)(new NextRequest(`http://localhost:3010${path}`)),
      ).toBe(true);
      const rewrite = await run(`http://localhost:3010${path}`);
      expect(new URL(rewrite!).pathname).toMatch(new RegExp(`/spa/[^/]+${path}$`));
    },
  );
});

describe('channel deep links', () => {
  it.each(['/channels', '/channels/chn_123'])(
    'keeps %s reachable after a full page reload',
    async (path) => {
      const request = new NextRequest(`http://localhost:3010${path}`);
      expect(createRouteMatcher(proxyConfig.matcher)(request)).toBe(true);
      expect(new URL((await run(request.url))!).pathname).toMatch(new RegExp(`/spa/[^/]+${path}$`));
    },
  );
});

describe('Evidentia Web on mobile', () => {
  it('rewrites mobile and desktop requests to the same local Web variant', async () => {
    const url = 'http://localhost:3010/agent/agt_1?hl=vi-VN';
    expect(await run(url, MOBILE_USER_AGENT)).toBe(await run(url));
  });
});

describe('public document deep links', () => {
  it.each(['/public-documents', '/public-documents/law-1', '/team/public-documents/law-1'])(
    'routes %s into the SPA on a direct request',
    async (path) => {
      const url = `http://localhost:3010${path}`;
      expect(unstable_doesMiddlewareMatch({ config: proxyConfig, url })).toBe(true);
      expect(new URL((await run(url))!).pathname).toMatch(new RegExp(`/spa/[^/]+${path}$`));
    },
  );
});
