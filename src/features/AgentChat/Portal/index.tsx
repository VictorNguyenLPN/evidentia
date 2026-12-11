import { lazy, Suspense } from 'react';

import { SurfaceSkeleton } from '@/components/Skeleton/Surface';

import { PortalPanel as Portal } from './features/Portal';

const PortalPanel = lazy(() =>
  import('./features/PortalPanel').then(({ PortalPanel }) => ({ default: PortalPanel })),
);

const ChatPortal = () => {
  return (
    <Portal>
      <Suspense fallback={<SurfaceSkeleton header={false} variant={'list'} />}>
        <PortalPanel mobile={false} />
      </Suspense>
    </Portal>
  );
};

export { ChatPortal };
