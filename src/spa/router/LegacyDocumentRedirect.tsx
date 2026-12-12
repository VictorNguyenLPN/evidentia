import { Navigate, useLocation, useParams } from 'react-router';

import { legacyDocumentLocation } from '@/features/ResourceLibraries/legacyLocation';

export const LegacyDocumentRedirect = () => {
  const { pathname, search, hash } = useLocation();
  const { workspaceSlug } = useParams();
  const target = legacyDocumentLocation(pathname, search, hash, workspaceSlug);
  return <Navigate replace to={target ?? '/spaces'} />;
};
