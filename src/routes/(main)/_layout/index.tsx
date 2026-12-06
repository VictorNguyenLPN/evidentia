'use client';

import { HotkeyScopeEnum } from '@lobechat/const/hotkeys';
import { Flexbox } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { type FC } from 'react';
import { Suspense } from 'react';
import { HotkeysProvider } from 'react-hotkeys-hook';
import { Outlet } from 'react-router';

import WorkspaceContextSlot from '@/business/client/WorkspaceContextSlot';
import { RouteSegmentSkeleton } from '@/components/Skeleton/RouteSegment';
import { BANNER_HEIGHT } from '@/features/AlertBanner/CloudBanner';
import { DesktopLayoutContainer } from '@/features/DesktopLayoutContainer';
import { HotkeyHelperPanel } from '@/features/HotkeyHelperPanel';
import { LegalAgentSync } from '@/features/LegalChat';
import { NavPanelShell } from '@/features/NavPanel/Shell';
import { DndContextWrapper } from '@/features/ResourceManager/DndContextWrapper';
import { RouteMetaBridge } from '@/features/RouteMeta';
import { usePlatform } from '@/hooks/usePlatform';
import { CmdkLazy } from '@/layout/GlobalProvider/CmdkLazy';
import { dynamic } from '@/libs/next/dynamic';
import { featureFlagsSelectors, useServerConfigStore } from '@/store/serverConfig';

import DesktopHome from '../home';
import DesktopHomeLayout from '../home/_layout';
import ClientLlmWaitResume from './ClientLlmWaitResume';
import GatewayMuxWarmup from './GatewayMuxWarmup';
import RegisterHotkeys from './RegisterHotkeys';
import { styles } from './style';

const CloudBanner = dynamic(() =>
  import('@/features/AlertBanner/CloudBanner').then((m) => ({ default: m.CloudBanner })),
);
const GlobalApprovalNotification = dynamic(() =>
  import('@/features/GlobalApprovalNotification').then((m) => ({
    default: m.GlobalApprovalNotification,
  })),
);

const Layout: FC = () => {
  const { isPWA } = usePlatform();
  const { showCloudPromotion, isLegalDemo } = useServerConfigStore(featureFlagsSelectors);

  return (
    <HotkeysProvider initiallyActiveScopes={[HotkeyScopeEnum.Global]}>
      <WorkspaceContextSlot>
        <RouteMetaBridge />
        {isLegalDemo && <LegalAgentSync />}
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
                <DesktopHome />
              </DesktopHomeLayout>
              <Suspense fallback={<RouteSegmentSkeleton />}>
                <Outlet />
              </Suspense>
            </DesktopLayoutContainer>
          </Flexbox>
        </DndContextWrapper>
        <Suspense fallback={null}>
          {!isLegalDemo && <HotkeyHelperPanel />}
          <GatewayMuxWarmup />
          <ClientLlmWaitResume />
          {!isLegalDemo && <RegisterHotkeys />}
          {!isLegalDemo && <CmdkLazy />}
          {!isLegalDemo && <GlobalApprovalNotification />}
        </Suspense>
      </WorkspaceContextSlot>
    </HotkeysProvider>
  );
};

export default Layout;
