import { resolveAuthLocale } from '../lib/locale';
import { buildAuthMeta } from '../lib/seo';

export const meta = () => buildAuthMeta(resolveAuthLocale(), '/oauth/device');

export { DeviceInputPage as default } from '@/features/Auth/OAuthDevice/DeviceInputPage';
