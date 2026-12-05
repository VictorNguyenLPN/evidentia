'use client';

import { ContextMenuHost, ModalHost, ToastHost, TooltipGroup } from '@lobehub/ui';
import { domMax, LazyMotion } from 'motion/react';
import { Component, type CSSProperties, lazy, memo, type PropsWithChildren, Suspense } from 'react';

import { LobeAnalyticsProviderWrapper } from '@/components/Analytics/LobeAnalyticsProviderWrapper';
import { DragUploadProvider } from '@/components/DragUploadZone/DragUploadProvider';
import { isDesktop } from '@/const/version';
import { useDevDockMounted } from '@/hooks/useDevDockMounted';
import { AuthProvider } from '@/layout/AuthProvider';
import { MarketAuthProvider } from '@/layout/AuthProvider/MarketAuth';
import { AppTheme } from '@/layout/GlobalProvider/AppTheme';
import { FaviconProvider } from '@/layout/GlobalProvider/FaviconProvider';
import { GroupWizardProvider } from '@/layout/GlobalProvider/GroupWizardProvider';
import { QueryProvider } from '@/layout/GlobalProvider/Query';
import {
  BuiltinAgentInitialization,
  StoreInitialization,
} from '@/layout/GlobalProvider/StoreInitialization';
import { PrePaintSignal } from '@/libs/replica/PrePaintSignal';
import { usePostRenderReady } from '@/spa/atoms/app';
import { ServerConfigStoreProvider } from '@/store/serverConfig/Provider';
import type { SPAServerConfig } from '@/types/spaServerConfig';

import { Locale } from './Locale';

if (isDesktop) {
  void import('@/libs/contextMenu').then(({ registerNativeContextMenuInterceptor }) => {
    registerNativeContextMenuInterceptor();
  });
}
const ServerVersionOutdatedAlert = lazy(() =>
  import('@/layout/GlobalProvider/ServerVersionOutdatedAlert').then((m) => ({
    default: m.ServerVersionOutdatedAlert,
  })),
);
const DevDock = lazy(() => import('@/features/DevDock').then((m) => ({ default: m.DevDock })));
const ImperativeMountHost = lazy(() =>
  import('@/components/ImperativeMount').then((m) => ({ default: m.ImperativeMountHost })),
);
const DynamicFavicon = lazy(() =>
  import('@/layout/GlobalProvider/DynamicFavicon').then((m) => ({ default: m.DynamicFavicon })),
);
const BackgroundActivityMonitor = lazy(() =>
  import('@/features/BackgroundActivity/Monitor').then((m) => ({
    default: m.BackgroundActivityMonitor,
  })),
);
const TaskDock = lazy(() => import('@/features/TaskDock').then((m) => ({ default: m.TaskDock })));

const devDockLayoutStyle: CSSProperties = {
  alignItems: 'center',
  display: 'flex',
  flex: 1,
  flexDirection: 'column',
  minHeight: 0,
  width: '100%',
};

class DevDockBoundary extends Component<PropsWithChildren, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export const DevDockLayout = memo<PropsWithChildren>(({ children }) => {
  const mounted = useDevDockMounted() && !window.location.pathname.startsWith('/popup/processes');

  return (
    <>
      <div style={devDockLayoutStyle}>{children}</div>
      {mounted && (
        <DevDockBoundary>
          <Suspense>
            <DevDock />
          </Suspense>
        </DevDockBoundary>
      )}
    </>
  );
});

DevDockLayout.displayName = 'DevDockLayout';

const SPAGlobalProvider = memo<PropsWithChildren>(({ children }) => {
  const postRenderReady = usePostRenderReady();
  const serverConfig: SPAServerConfig | undefined = window.__SERVER_CONFIG__;

  const locale = document.documentElement.lang || 'en-US';
  const isMobile =
    (serverConfig?.isMobile ?? typeof __MOBILE__ !== 'undefined') ? __MOBILE__ : false;

  const content = (
    <AuthProvider>
      <MarketAuthProvider isDesktop={isDesktop}>
        <StoreInitialization />

        {isDesktop && (
          <Suspense>
            <ServerVersionOutdatedAlert />
          </Suspense>
        )}
        <FaviconProvider>
          {postRenderReady && (
            <Suspense>
              <DynamicFavicon />
            </Suspense>
          )}
          <GroupWizardProvider>
            <DragUploadProvider>
              <LazyMotion features={domMax}>
                <TooltipGroup layoutAnimation={false}>
                  <LobeAnalyticsProviderWrapper>
                    <PrePaintSignal>
                      <BuiltinAgentInitialization />
                      <DevDockLayout>{children}</DevDockLayout>
                    </PrePaintSignal>
                  </LobeAnalyticsProviderWrapper>
                </TooltipGroup>
                <ModalHost />
                <ToastHost />
                <ContextMenuHost />
                <Suspense>
                  <TaskDock />
                  {isDesktop && !window.location.pathname.startsWith('/popup') && (
                    <BackgroundActivityMonitor />
                  )}
                  <ImperativeMountHost />
                </Suspense>
              </LazyMotion>
            </DragUploadProvider>
          </GroupWizardProvider>
        </FaviconProvider>
      </MarketAuthProvider>
    </AuthProvider>
  );

  return (
    <Locale defaultLang={locale}>
      <AppTheme>
        <ServerConfigStoreProvider
          featureFlags={serverConfig?.featureFlags}
          isMobile={isMobile}
          serverConfig={serverConfig?.config}
        >
          <QueryProvider>{content}</QueryProvider>
        </ServerConfigStoreProvider>
      </AppTheme>
    </Locale>
  );
});

SPAGlobalProvider.displayName = 'SPAGlobalProvider';

export { SPAGlobalProvider };
