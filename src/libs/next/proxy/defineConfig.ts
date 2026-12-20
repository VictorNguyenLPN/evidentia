import debug from 'debug';
import { type NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { UAParser } from 'ua-parser-js';
import urlJoin from 'url-join';

import { auth } from '@/auth';
import { ADMIN_DEV_ORIGIN, isAdminPagePath } from '@/const/adminPaths';
import { LOBE_LOCALE_COOKIE } from '@/const/locale';
import { appEnv } from '@/envs/app';
import { authEnv } from '@/envs/auth';
import { getAdminOrigin, isAdminHost } from '@/libs/better-auth/adminOrigin';
import { getRequestAuth } from '@/libs/better-auth/requestAuth';
import { type Locales, matchLocale, normalizeLocale } from '@/locales/resources';
import { hasAdminRole } from '@/utils/adminRole';
import { parseBrowserLanguage } from '@/utils/locale';
import { RouteVariants } from '@/utils/server/routeVariants';

import { authSpaRoutes, nextjsOnlyRoutes } from '../nextjsOnlyRoutes';
import { createRouteMatcher } from './createRouteMatcher';

// Create debug logger instances
const logDefault = debug('middleware:default');
const logBetterAuth = debug('middleware:better-auth');

// Dev-only debug proxy route should bypass all middleware rewrites.
const dangerousLocalDevProxyRoute = '/_dangerous_local_dev_proxy';

const signInUrl = ({ nextUrl }: NextRequest, origin: string) => {
  const destination = new URL('/signin', origin);
  const callback = new URL(origin);
  callback.pathname = nextUrl.pathname;
  callback.search = nextUrl.search;
  destination.searchParams.set('callbackUrl', callback.href);
  for (const key of ['hl', 'utm_source']) {
    const value = nextUrl.searchParams.get(key);
    if (value) destination.searchParams.set(key, value);
  }
  return destination;
};

const persistLocaleCookie = (
  response: NextResponse,
  request: NextRequest,
  explicitlyLocale: Locales | undefined,
) => {
  if (!explicitlyLocale) return;
  const existingLocale = request.cookies.get(LOBE_LOCALE_COOKIE)?.value;
  if (existingLocale) return;
  response.cookies.set(LOBE_LOCALE_COOKIE, explicitlyLocale, {
    // 90 days is a balanced persistence for locale preference
    maxAge: 60 * 60 * 24 * 90,
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
};

export function defineConfig() {
  // `/oauth/connector` holds backend route handlers (custom connector OAuth callback
  // and client metadata document); the rest of `/oauth/*` (e.g. /oauth/callback/success)
  // are SPA pages, so scope the passthrough to the connector subtree only.
  const backendApiEndpoints = [
    '/api',
    '/trpc',
    '/webapi',
    '/oidc',
    '/oauth/connector',
    '/share/file/',
    '/share/document/',
    '/share/conversation/',
  ];

  const defaultMiddleware = (request: NextRequest) => {
    const url = new URL(request.url);
    logDefault('Processing request: %s %s', request.method, request.url);

    // skip all api requests
    if (backendApiEndpoints.some((path) => url.pathname.startsWith(path))) {
      logDefault('Skipping API request: %s', url.pathname);
      return NextResponse.next();
    }

    // locale has three levels
    // 1. search params
    // 2. cookie
    // 3. browser

    // highest priority is explicitly in search params, like ?hl=zh-CN
    const explicitlyLocale = url.searchParams.get('hl') || undefined;

    // if it's a new user, there's no cookie, So we need to use the fallback language parsed by accept-language
    const browserLanguage = parseBrowserLanguage(request.headers);

    const locale =
      explicitlyLocale || request.cookies.get(LOBE_LOCALE_COOKIE)?.value || browserLanguage;

    const ua = request.headers.get('user-agent');

    const device = new UAParser(ua || '').getDevice();

    logDefault('User preferences: %O', {
      browserLanguage,
      deviceType: device.type,
      hasCookies: {
        locale: !!request.cookies.get(LOBE_LOCALE_COOKIE)?.value,
      },
      locale,
    });

    // Use supported locale tags only when building rewrite paths and preference cookies.
    const safeLocale = normalizeLocale(locale);
    const localeToPersist = matchLocale(explicitlyLocale);

    // 2. Create normalized preference values
    const route = RouteVariants.serializeVariants({
      isMobile: false,
      locale: safeLocale,
    });

    logDefault('Serialized route variant: %s', route);

    // if app is in docker, rewrite to self container
    // https://github.com/lobehub/lobe-chat/issues/5876
    if (appEnv.MIDDLEWARE_REWRITE_THROUGH_LOCAL) {
      logDefault('Local container rewrite enabled: %O', {
        host: '127.0.0.1',
        original: url.toString(),
        port: process.env.PORT || '3210',
        protocol: 'http',
      });

      url.protocol = 'http';
      url.host = '127.0.0.1';
      url.port = process.env.PORT || '3210';
    }

    if (
      url.pathname === dangerousLocalDevProxyRoute ||
      url.pathname.startsWith(`${dangerousLocalDevProxyRoute}/`)
    ) {
      logDefault('Skipping rewrite for dangerous local dev proxy route: %s', url.pathname);
      return NextResponse.next();
    }

    const isAuthSpaRoute = authSpaRoutes.some(
      (route) => url.pathname === route || url.pathname.startsWith(`${route}/`),
    );

    // Auth SPA routes: rewrite to /spa-auth/[locale]/[[...path]] catch-all
    if (isAuthSpaRoute) {
      const authSpaPath = `/spa-auth/${safeLocale}${url.pathname}`;
      logDefault('Auth SPA route, rewriting to: %s', authSpaPath);
      url.pathname = authSpaPath;

      const response = NextResponse.rewrite(url);
      persistLocaleCookie(response, request, localeToPersist);

      return response;
    }

    const isNextjsRoute = nextjsOnlyRoutes.some((r) => url.pathname.startsWith(r));

    // SPA routes: rewrite to /spa/[variants]/[...path] catch-all
    if (!isNextjsRoute) {
      const spaPath = `/spa/${route}${url.pathname === '/' ? '' : url.pathname}`;
      logDefault('SPA route, rewriting to: %s', spaPath);
      url.pathname = spaPath;

      const response = NextResponse.rewrite(url);
      persistLocaleCookie(response, request, localeToPersist);

      return response;
    }

    // Next.js App Router routes: rewrite with variants prefix
    const nextPathname = `/${route}` + (url.pathname === '/' ? '' : url.pathname);
    const nextURL = appEnv.MIDDLEWARE_REWRITE_THROUGH_LOCAL
      ? urlJoin(url.origin, nextPathname)
      : nextPathname;

    logDefault('URL rewrite: %O', {
      isLocalRewrite: appEnv.MIDDLEWARE_REWRITE_THROUGH_LOCAL,
      nextPathname,
      nextURL,
      originalPathname: url.pathname,
    });

    url.pathname = nextPathname;

    logDefault('nextURL after rewrite: %s', url.toString());
    // build rewrite response first
    const rewrite = NextResponse.rewrite(url, { status: 200 });

    persistLocaleCookie(rewrite, request, localeToPersist);

    return rewrite;
  };

  const isPublicRoute = createRouteMatcher([
    // backend api
    '/api/v1(.*)', // OpenAPI routes should use OpenAPI auth (API Key/OIDC), not BetterAuth session
    '/api/auth(.*)',
    '/api/webhooks(.*)',
    '/api/workflows(.*)',
    '/api/agent(.*)',
    '/api/acceptance-review(.*)',
    '/api/dev(.*)',
    '/webapi(.*)',
    '/trpc(.*)',
    // version
    '/api/version',
    '/api/desktop/(.*)',
    // Composio OAuth callback — hit via a cross-site redirect from the provider
    // after Composio-managed auth; only renders a popup-closing page, so it must
    // not be session-gated.
    '/api/composio/oauth/callback',
    // better auth
    '/signin',
    '/signup',
    '/auth-error',
    '/verify-email',
    '/reset-password',
    // oauth
    // Make only the consent view public (GET page), not other oauth paths
    '/oauth/consent/(.*)',
    // Custom connector OAuth callback — hit via a cross-site redirect from the
    // provider, carries its own code+state, so it must not be session-gated.
    '/oauth/connector/callback',
    // Client ID Metadata Document — fetched by the provider's authorization server.
    '/oauth/connector/client-metadata.json',
    '/oidc/handoff',
    '/oidc/device/auth',
    '/oidc/token',
    // RFC 7009 / RFC 7662: native clients revoke (sign out) and introspect with
    // their client_id and token; a session gate sent them to the sign-in page.
    '/oidc/token/revocation',
    '/oidc/token/introspection',
    // OIDC protocol endpoints a client reads before (or without) any browser
    // session: discovery and JWKS are public by spec, and userinfo authenticates
    // with the bearer access token the provider itself checks. Session-gating them
    // redirects non-browser callers to the sign-in HTML, which is what a
    // third-party app registered through Settings → OAuth Apps hits first.
    '/oidc/.well-known/openid-configuration',
    '/oidc/jwks',
    '/oidc/me',
    // The review popup's last page: a code or a refusal for the opener, never a session read.
    '/oidc/acceptance/callback',
    // Interaction details for the consent/login page — must be reachable
    // before the user has a session, so it cannot be session-gated.
    '/oidc/interaction/(.*)',
    // market
    '/market-auth-callback',
    // public share pages
    '/share(.*)',
    // retired standalone report links (/verify/:runId) — they now redirect to
    // the run's acceptance round, and must stay reachable without a session:
    // the run id is still the read capability, enforced by the run's own
    // `visibility` in `verify.getRunAcceptanceRound`.
    '/verify/(.*)',
    // acceptance decision page — the id is the capability; the tRPC layer
    // enforces the aggregate's `visibility` (a private aggregate 404s for
    // anyone but the owner / workspace members).
    '/acceptance/(.*)',
    // messenger verify-im — page itself handles unauth (in-page sign-in CTA)
    // and the random_id token is the actual capability check; no need for
    // session-protected access at the middleware layer.
    '/verify-im',
  ]);

  const betterAuthMiddleware = async (req: NextRequest) => {
    logBetterAuth('BetterAuth middleware processing request: %s %s', req.method, req.url);

    const { pathname, search } = req.nextUrl;
    const adminOrigin = getAdminOrigin();
    const onAdminHost = isAdminHost(req.headers, adminOrigin);
    if (pathname === '/_spa-admin/index.html') return new Response(null, { status: 404 });
    if (pathname === '/admin' || pathname.startsWith('/admin/')) {
      const path = pathname.slice('/admin'.length) || '/';
      if (!adminOrigin || !isAdminPagePath(path)) return new Response(null, { status: 404 });
      return NextResponse.redirect(new URL(path + search, adminOrigin));
    }

    if (adminOrigin && onAdminHost && isAdminPagePath(pathname)) {
      const headers = { 'Cache-Control': 'no-store' };
      const session = await (
        await getRequestAuth(req.headers)
      ).api.getSession({ headers: req.headers });
      if (!session?.user) {
        return NextResponse.redirect(signInUrl(req, adminOrigin), { headers });
      }
      const role = 'role' in session.user ? session.user.role : undefined;
      if (typeof role !== 'string' || !hasAdminRole(role)) {
        return new Response('Forbidden', { headers, status: 403 });
      }

      if (process.env.NODE_ENV === 'development' && adminOrigin === ADMIN_DEV_ORIGIN) {
        try {
          // Vite serves its transformed entry outside the document proxy.
          const entry = await fetch(new URL('/index.html', ADMIN_DEV_ORIGIN), {
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
          });
          if (entry.ok) {
            return new Response(entry.body, {
              headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
            });
          }
        } catch (error) {
          logBetterAuth('Admin dev entry failed: %O', error);
        }
        return new Response('The Admin page could not load. Reload to try again.', {
          headers,
          status: 503,
        });
      }

      return NextResponse.rewrite(new URL('/_spa-admin/index.html', req.url), { headers });
    }

    if (onAdminHost && !isPublicRoute(req)) return new Response(null, { status: 404 });

    const response = defaultMiddleware(req);

    // when enable auth protection, only public route is not protected, others are all protected
    const isProtected = !isPublicRoute(req);

    logBetterAuth('Route protection status: %s, %s', req.url, isProtected ? 'protected' : 'public');

    // Skip session lookup for public routes to reduce latency
    if (!isProtected) return response;

    // Get full session with user data (Next.js 15.2.0+ feature)
    const session = await auth.api.getSession({
      headers: req.headers,
    });

    const isLoggedIn = !!session?.user;

    logBetterAuth('BetterAuth session status: %O', {
      isLoggedIn,
      userId: session?.user?.id,
    });

    if (!isLoggedIn) return Response.redirect(signInUrl(req, appEnv.APP_URL));

    return response;
  };

  logDefault('Middleware configuration: %O', { enableOIDC: authEnv.ENABLE_OIDC });

  return { middleware: betterAuthMiddleware };
}
