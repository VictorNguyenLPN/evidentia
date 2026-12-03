import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/oauth/consent');

export { OAuthConsent as default } from '@/features/Auth/OAuthConsent';
