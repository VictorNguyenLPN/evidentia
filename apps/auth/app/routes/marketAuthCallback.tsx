import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/market-auth-callback');

export { MarketAuthCallbackPage as default } from '@/features/Auth/MarketAuthCallback';
