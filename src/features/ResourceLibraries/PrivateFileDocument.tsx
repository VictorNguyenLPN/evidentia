import { Flexbox } from '@lobehub/ui';

import { FileDocumentPreview } from '@/features/FileViewer/FileDocumentPreview';
import { PageHeader } from '@/features/NavHeader/PageHeader';

import { LibraryItemHeader, LibraryItemHeaderSkeleton } from './LibraryItemHeader';
import { LibrarySurface } from './LibrarySurface';
import { PrivateFileSkeleton } from './PrivateLibrarySkeleton';

export const PrivateFileDocument = ({ id, path }: { id: string; path: string }) => (
  <FileDocumentPreview
    fileId={id}
    loading={<PrivateFileSkeleton />}
    renderLayout={(body, file, loading) => (
      <LibrarySurface
        header={
          file ? (
            <LibraryItemHeader
              favorite={{ path, targetId: id, title: file.name, type: 'file' }}
              title={file.name}
              updatedAt={file.updatedAt}
            />
          ) : loading ? (
            <LibraryItemHeaderSkeleton />
          ) : (
            <PageHeader />
          )
        }
      >
        <Flexbox height={'min(75vh, 900px)'}>{body}</Flexbox>
      </LibrarySurface>
    )}
  />
);
