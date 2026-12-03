import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/oauth/device/confirm');

export { DeviceConfirmPage as default } from '@/features/Auth/OAuthDevice/DeviceConfirmPage';
