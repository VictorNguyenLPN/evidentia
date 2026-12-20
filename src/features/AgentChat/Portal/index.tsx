import { lazy, Suspense, useState } from 'react';

import { SurfaceSkeleton } from '@/components/Skeleton/Surface';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useChatStore } from '@/store/chat';

import { PortalPanel as Portal } from './features/Portal';

const PortalPanel = lazy(() =>
  import('./features/PortalPanel').then(({ PortalPanel }) => ({ default: PortalPanel })),
);

const ChatPortal = () => {
  const mobile = useIsMobileWeb();
  const showMobilePortal = useChatStore((s) => mobile && s.showPortal);
  const [hasOpenedMobile, setHasOpenedMobile] = useState(showMobilePortal);
  if (showMobilePortal && !hasOpenedMobile) setHasOpenedMobile(true);
  if (mobile && !showMobilePortal && !hasOpenedMobile) return null;

  const panel = (
    <Suspense fallback={mobile ? null : <SurfaceSkeleton header={false} variant={'list'} />}>
      <PortalPanel mobile={mobile} />
    </Suspense>
  );

  return mobile ? panel : <Portal>{panel}</Portal>;
};

export { ChatPortal };
