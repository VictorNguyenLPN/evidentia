import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/auth-error');

export { AuthErrorPage as default } from '@/features/Auth/AuthError';
