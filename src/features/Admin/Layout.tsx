import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useLayoutEffect } from 'react';
import { Outlet, useMatch, useMatches } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import { RouteLoading } from '@/components/Skeleton/RouteSegment';
import { DesktopLayoutContainer } from '@/features/DesktopLayoutContainer';
import { findRouteTitleKey } from '@/features/NavHeader/routeTitle';
import { useRouteTitle } from '@/features/NavHeader/useRouteTitle';
import { NavPanel, NavPanelPortal } from '@/features/NavPanel';
import { NavPanelFooterContext } from '@/features/NavPanel/NavPanelFooter';
import { LibrarySurface } from '@/features/ResourceLibraries/LibrarySurface';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { hasAdminRole, useSession } from '@/libs/better-auth/authClient';
import { removeStaticLoadingScreen } from '@/spa/loadingScreen';
import { useGlobalStore } from '@/store/global';
import { useServerConfigStore } from '@/store/serverConfig';

import { AdminAccessError } from './AccessError';
import { AdminSidebar } from './Sidebar';
import { AdminSidebarAccount } from './SidebarAccount';

const styles = stylex.create({
  content: { flex: '1', minHeight: 0, minWidth: 0, overflow: 'auto' },
  layout: { backgroundColor: cssVar.colorBgLayout },
});

const AdminLayout = () => {
  const { data, error, isPending, refetch } = useSession();
  const mobile = useIsMobileWeb();
  const matches = useMatches();
  const providerPage = useMatch('/provider/:providerId?');
  const title = useRouteTitle(findRouteTitleKey(matches.map(({ handle }) => handle)));
  const useInitServerConfig = useServerConfigStore((s) => s.useInitServerConfig);
  const useInitSystemStatus = useGlobalStore((s) => s.useInitSystemStatus);
  useInitServerConfig();
  useInitSystemStatus();
  useLayoutEffect(() => {
    if (!isPending) removeStaticLoadingScreen();
  }, [isPending]);
  useEffect(() => {
    if (title) document.title = `${title} · Evidentia Admin`;
  }, [title]);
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
    <NavPanelFooterContext value={user ? <AdminSidebarAccount /> : null}>
      <NavPanelPortal navKey="home">
        <AdminSidebar showSections={!isPending && !error && isAdmin} />
      </NavPanelPortal>
      <Flexbox
        horizontal
        className={stylex.props(styles.layout).className}
        height="100%"
        width="100%"
      >
        {!mobile && <NavPanel />}
        <DesktopLayoutContainer>
          <div {...stylex.props(styles.content)}>
            {providerPage && isAdmin && !error && !isPending ? (
              content
            ) : (
              <LibrarySurface title={title ?? ''}>{content}</LibrarySurface>
            )}
          </div>
        </DesktopLayoutContainer>
      </Flexbox>
    </NavPanelFooterContext>
  );
};

export { AdminLayout };
