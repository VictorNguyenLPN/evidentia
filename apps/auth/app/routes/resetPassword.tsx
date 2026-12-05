import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/reset-password');

export { ResetPasswordPage as default } from '@/features/Auth/ResetPassword';
