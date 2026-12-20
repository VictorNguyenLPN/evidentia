import { SafeBoundary } from '@/components/ErrorBoundary';
import { dynamic, type Loader } from '@/libs/next/dynamic';
import { isChunkLoadError, notifyChunkError } from '@/utils/chunkError';

import { ContentLoading } from './ContentLoading';

const handleError = (error: unknown) => {
  if (isChunkLoadError(error)) notifyChunkError(error);
};

/** Load panel or dialog content inside its already-mounted shell. */
export const dynamicContent = <P extends object>(loader: Loader<P>) => {
  const Content = dynamic(loader, { loading: ContentLoading, ssr: false });
  return function DynamicContent(props: P) {
    return (
      <SafeBoundary variant="alert" onError={handleError}>
        <Content {...props} />
      </SafeBoundary>
    );
  };
};
