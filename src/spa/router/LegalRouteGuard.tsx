import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { isLegalPathAllowed } from '@/const/legalPolicy';
import { parseRootSegment, RESERVED_ROOT_SEGMENTS } from '@/features/Workspace/rootSegments';
import { StaticLoadingHold } from '@/spa/StaticLoadingHold';
import { useServerConfigStore } from '@/store/serverConfig';

export const LegalRouteGuard = ({ children }: { children: ReactNode }) => {
  const { pathname, search, hash } = useLocation();
  const initialized = useServerConfigStore((s) => s.serverConfigInit);
  const loaded = useServerConfigStore((s) => s.serverConfigLoaded);

  if (!loaded)
    return initialized ? (
      <AsyncError variant="page" onRetry={() => window.location.reload()} />
    ) : (
      <StaticLoadingHold />
    );
  if (!isLegalPathAllowed(pathname)) return <Navigate replace to="/" />;
  // Canonicalize saved Home chat URLs before mounting hydration and store subscriptions.
  const params = new URLSearchParams(search);
  if (
    params.has('topic') &&
    (pathname === '/' ||
      (/^\/[^/]+\/?$/.test(pathname) && !RESERVED_ROOT_SEGMENTS.has(parseRootSegment(pathname)!)))
  ) {
    if (!params.has('chat')) params.set('chat', params.get('topic')!);
    params.delete('topic');
    return <Navigate replace to={{ pathname, search: params.toString(), hash }} />;
  }
  return children;
};
