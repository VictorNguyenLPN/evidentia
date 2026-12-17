import { getServerFeatureFlagsValue } from '@/config/featureFlags';
import { ADMIN_DEV_ORIGIN } from '@/const/adminPaths';
import { appEnv } from '@/envs/app';
import { authEnv } from '@/envs/auth';
import { getAdminOrigin, isAdminHost } from '@/libs/better-auth/adminOrigin';
import {
  buildAnalyticsConfig,
  fetchViteDevTemplate,
  renderSpaHtml,
  viteDevUnavailable,
} from '@/libs/spaHtml';
import { locales, normalizeLocale } from '@/locales/resources';
import { getServerAuthConfig } from '@/server/globalConfig/getServerAuthConfig';
import { type AuthSPAServerConfig } from '@/types/spaServerConfig';

import { buildSeoMeta } from './seoMeta';

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

const isDev = process.env.NODE_ENV === 'development';

async function getTemplate(adminDev: boolean): Promise<string> {
  if (isDev) {
    return adminDev
      ? fetchViteDevTemplate('/index.auth.html', ADMIN_DEV_ORIGIN, AbortSignal.timeout(5000))
      : fetchViteDevTemplate('/index.auth.html');
  }

  const { authHtmlTemplate } = await import('../../authHtmlTemplate');

  return authHtmlTemplate;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string; path?: string[] }> },
) {
  const { locale: rawLocale, path } = await params;
  const locale = normalizeLocale(rawLocale);
  const adminDev =
    isDev &&
    getAdminOrigin() === ADMIN_DEV_ORIGIN &&
    isAdminHost(request.headers, ADMIN_DEV_ORIGIN);
  let template: string;
  try {
    template = await getTemplate(adminDev);
  } catch (error) {
    if (!isDev) throw error;
    return viteDevUnavailable(error, adminDev ? 'Admin sign-in' : 'sign-in');
  }

  const authConfig: AuthSPAServerConfig = {
    analyticsConfig: buildAnalyticsConfig(),
    config: getServerAuthConfig(),
    enableOIDC: authEnv.ENABLE_OIDC,
    featureFlags: getServerFeatureFlagsValue(),
    globalCDN: appEnv.CDN_USE_GLOBAL,
  };

  const pathname = `/${(path ?? []).join('/')}`;
  const seoMeta = await buildSeoMeta(locale, pathname);

  return renderSpaHtml(template, { seoMeta, serverConfig: authConfig });
}
