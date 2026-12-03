import { Suspense } from 'react';

import { SurfaceSkeleton } from '@/components/Skeleton/Surface';
import { PortalPanel as Portal } from '@/features/AgentChat/Portal/features/Portal';
import { PortalPanel } from '@/features/AgentChat/Portal/features/PortalPanel';

const ChatPortal = () => {
  return (
    <Portal>
      <Suspense fallback={<SurfaceSkeleton header={false} variant={'list'} />}>
        <PortalPanel mobile={false} />
      </Suspense>
    </Portal>
  );
};

export default ChatPortal;
