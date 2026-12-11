'use client';

import { HotkeyScopeEnum } from '@lobechat/const/hotkeys';
import { Flexbox } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { type FC, lazy, Suspense } from 'react';
import { HotkeysProvider } from 'react-hotkeys-hook';
import { Outlet } from 'react-router';

import WorkspaceContextSlot from '@/business/client/WorkspaceContextSlot';
import { ConversationSegmentSkeleton } from '@/components/Skeleton/Conversation/Segment';
import { delayed } from '@/components/Skeleton/Delayed';
import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { BANNER_HEIGHT } from '@/features/AlertBanner/CloudBanner';
import { DesktopLayoutContainer } from '@/features/DesktopLayoutContainer';
import { LegalAgentSync } from '@/features/LegalChat/LegalAgentSync';
import { NavPanelShell } from '@/features/NavPanel/Shell';
import { DndContextWrapper } from '@/features/ResourceManager/DndContextWrapper';
import { RouteMetaBridge } from '@/features/RouteMeta';
import { usePlatform } from '@/hooks/usePlatform';
import { dynamic } from '@/libs/next/dynamic';
import { loadRouteWithBuiltinToolSurfaces } from '@/spa/initialize/toolSurfaces';
import { featureFlagsSelectors, useServerConfigStore } from '@/store/serverConfig';

import DesktopHomeLayout from '../home/_layout';
import ClientLlmWaitResume from './ClientLlmWaitResume';
import GatewayMuxWarmup from './GatewayMuxWarmup';
import { styles } from './style';

const CloudBanner = dynamic(() =>
  import('@/features/AlertBanner/CloudBanner').then((m) => ({ default: m.CloudBanner })),
);

const DesktopHome = lazy(() => loadRouteWithBuiltinToolSurfaces(() => import('../home')));

const Layout: FC = () => {
  const { isPWA } = usePlatform();
  const { showCloudPromotion } = useServerConfigStore(featureFlagsSelectors);

  return (
    <HotkeysProvider initiallyActiveScopes={[HotkeyScopeEnum.Global]}>
      <WorkspaceContextSlot>
        <RouteMetaBridge />
        <LegalAgentSync />
        <Suspense fallback={null}>{showCloudPromotion && <CloudBanner />}</Suspense>
        <DndContextWrapper>
          <Flexbox
            horizontal
            height={showCloudPromotion ? `calc(100% - ${BANNER_HEIGHT}px)` : '100%'}
            width={'100%'}
            className={
              stylex.props(isPWA ? styles.mainContainerPWA : styles.mainContainer).className
            }
          >
            <NavPanelShell />
            <DesktopLayoutContainer>
              <DesktopHomeLayout>
                <Suspense fallback={delayed(<ConversationSegmentSkeleton />)}>
                  <DesktopHome />
                </Suspense>
              </DesktopHomeLayout>
              <Suspense fallback={<RouteSegmentSkeleton />}>
                <Outlet />
              </Suspense>
            </DesktopLayoutContainer>
          </Flexbox>
        </DndContextWrapper>
        <Suspense fallback={null}>
          <GatewayMuxWarmup />
          <ClientLlmWaitResume />
        </Suspense>
      </WorkspaceContextSlot>
    </HotkeysProvider>
  );
};

export default Layout;
