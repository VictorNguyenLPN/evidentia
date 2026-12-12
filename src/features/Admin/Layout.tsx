import { Outlet, useMatch, useMatches } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { RouteLoading } from '@/components/Skeleton/RouteSegment';
import { findRouteTitleKey } from '@/features/NavHeader/routeTitle';
import { useRouteTitle } from '@/features/NavHeader/useRouteTitle';
import { LibrarySurface } from '@/features/ResourceLibraries/LibrarySurface';
import { hasAdminRole, useSession } from '@/libs/better-auth/authClient';

import { AdminAccessError } from './AccessError';
import { AdminSidebar } from './Sidebar';

const AdminLayout = () => {
  const { data, error, isPending, refetch } = useSession();
  const matches = useMatches();
  const providerPage = useMatch('/admin/provider/:providerId?');
  const title = useRouteTitle(findRouteTitleKey(matches.map(({ handle }) => handle)));
  const user = data?.user;
  const isAdmin = hasAdminRole(user?.role);

  let content;
  if (isPending) {
    content = <RouteLoading />;
  } else if (error && error.status !== 401) {
    content = <AsyncError error={error} variant="page" onRetry={() => void refetch()} />;
  } else if (!user || error?.status === 401) {
    content = <AdminAccessError status={401} />;
  } else if (!isAdmin) {
    content = <AdminAccessError status={403} />;
  } else {
    content = <Outlet context={user.id} key={user.id} />;
  }

  return (
    <>
      <AdminSidebar showSections={!isPending && !error && isAdmin} />
      {providerPage && isAdmin && !error && !isPending ? (
        content
      ) : (
        <LibrarySurface title={title ?? ''}>{content}</LibrarySurface>
      )}
    </>
  );
};

export { AdminLayout };
