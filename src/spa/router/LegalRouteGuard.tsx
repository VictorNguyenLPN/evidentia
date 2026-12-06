import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { isLegalPathAllowed } from '@/const/legalPolicy';
import { StaticLoadingHold } from '@/spa/StaticLoadingHold';
import { useServerConfigStore } from '@/store/serverConfig';

export const LegalRouteGuard = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const initialized = useServerConfigStore((s) => s.serverConfigInit);
  const loaded = useServerConfigStore((s) => s.serverConfigLoaded);

  if (!loaded)
    return initialized ? (
      <AsyncError variant="page" onRetry={() => window.location.reload()} />
    ) : (
      <StaticLoadingHold />
    );
  if (!isLegalPathAllowed(pathname)) return <Navigate replace to="/" />;
  return children;
};
