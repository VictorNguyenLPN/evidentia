import { auth } from '@/auth';

import { getAdminOrigin, isAdminHost } from './adminOrigin';

let adminAuth: Promise<typeof auth> | undefined;

export const getRequestAuth = async (headers: Headers) => {
  const origin = getAdminOrigin();
  if (!origin || !isAdminHost(headers, origin)) return auth;

  adminAuth ??= import('./defineConfig').then(({ defineConfig }) =>
    defineConfig({ adminOrigin: origin, cookiePrefix: 'evidentia-admin', plugins: [] }),
  );
  return adminAuth;
};
