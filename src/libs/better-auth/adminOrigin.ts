import { ADMIN_DEV_ORIGIN } from '@/const/adminPaths';

export const getAdminOrigin = () => {
  const value =
    process.env.ADMIN_URL || (process.env.NODE_ENV === 'development' ? ADMIN_DEV_ORIGIN : '');
  if (!value) return;

  try {
    const url = new URL(value);
    if (url.origin === process.env.APP_URL?.replace(/\/$/, '')) return;
    const localDevelopment =
      process.env.NODE_ENV === 'development' && url.origin === ADMIN_DEV_ORIGIN;
    if (
      (url.protocol === 'https:' || localDevelopment) &&
      (value === url.origin || value === `${url.origin}/`)
    ) {
      return url.origin;
    }
  } catch {
    // An invalid deployment value leaves the admin host disabled.
  }
};

export const isAdminHost = (headers: Headers, origin = getAdminOrigin()) =>
  !!origin && headers.get('host')?.toLowerCase() === new URL(origin).host;
