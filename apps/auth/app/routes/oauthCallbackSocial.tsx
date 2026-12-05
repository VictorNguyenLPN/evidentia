import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/oauth/callback/social');

export { SocialOAuthCallbackPage as default } from '@/features/Auth/OAuthCallback/Social';
