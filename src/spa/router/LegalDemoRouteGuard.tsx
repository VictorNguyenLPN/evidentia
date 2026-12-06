import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { isLegalDemoPathAllowed } from '@/const/legalDemo';
import { StaticLoadingHold } from '@/spa/StaticLoadingHold';
import { useServerConfigStore } from '@/store/serverConfig';

export const LegalDemoRouteGuard = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const initialized = useServerConfigStore((s) => s.serverConfigInit);
  const loaded = useServerConfigStore((s) => s.serverConfigLoaded);
  const legalDemo = useServerConfigStore((s) => s.featureFlags.isLegalDemo);
  if (!loaded)
    return initialized ? (
      <AsyncError variant="page" onRetry={() => window.location.reload()} />
    ) : (
      <StaticLoadingHold />
    );
  if (legalDemo && !isLegalDemoPathAllowed(pathname)) return <Navigate replace to="/" />;
  return children;
};
