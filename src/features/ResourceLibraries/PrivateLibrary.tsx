'use client';

import { Button, Flexbox, toast } from '@lobehub/ui';
import { FilePenLine, FileUp } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { usePermission } from '@/hooks/usePermission';
import { useFileStore } from '@/store/file';
import { revalidateResources } from '@/store/file/slices/resource/hooks';
import { pageActions } from '@/store/page';

import { LibrarySurface, PersonalLibraryScope } from './LibrarySurface';
import { ManageDocumentActions } from './ManageDocumentActions';
import { PrivateCatalogue } from './PrivateCatalogue';
import { PrivateItemSkeleton } from './PrivateLibrarySkeleton';

const ManagedDocument = lazy(() =>
  import('./ManagedDocument').then(({ ManagedDocument }) => ({ default: ManagedDocument })),
);
const ChunkDrawer = lazy(() =>
  import('@/features/ResourceManager/components/ChunkDrawer').then(({ ChunkDrawer }) => ({
    default: ChunkDrawer,
  })),
);

const PrivateLibrary = () => {
  const { t } = useTranslation(['common', 'file']);
  const mobile = useIsMobileWeb();
  const { allowed: canCreate } = usePermission('create_content');
  const { allowed: canEdit } = usePermission('edit_own_content');
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const uploadInput = useRef<HTMLInputElement>(null);
  const upload = useFileStore((s) => s.pushDockFileList);
  const chunkOpen = useFileStore((s) => !!s.chunkDetailId);
  const title = t('navigation.privateLibrary');
  const createPageLabel = t('libraries.createPage', { ns: 'file' });
  const uploadLabel = t('libraries.upload', { ns: 'file' });

  const item = params.get('item');
  if (item)
    return (
      <Suspense fallback={<PrivateItemSkeleton canEdit={canEdit} id={item} />}>
        <ManagedDocument canEdit={canEdit} id={item} key={item} />
      </Suspense>
    );

  return (
    <LibrarySurface
      title={title}
      right={
        <Flexbox horizontal gap={8}>
          <Button
            aria-label={createPageLabel}
            disabled={!canCreate}
            icon={FilePenLine}
            loading={creating}
            size={'small'}
            onClick={async () => {
              setCreating(true);
              try {
                const document = await pageActions.createPage({
                  title: t('pageList.untitled', { ns: 'file' }),
                });
                setParams((current) => {
                  const next = new URLSearchParams(current);
                  next.set('item', document.id);
                  return next;
                });
                void revalidateResources();
              } catch {
                toast.error(t('operationFailed'));
              } finally {
                setCreating(false);
              }
            }}
          >
            {!mobile && createPageLabel}
          </Button>
          <Button
            aria-label={uploadLabel}
            disabled={!canCreate}
            icon={FileUp}
            loading={uploading}
            size={'small'}
            variant={'primary'}
            onClick={() => uploadInput.current?.click()}
          >
            {!mobile && uploadLabel}
          </Button>
          <input
            hidden
            multiple
            disabled={!canCreate || uploading}
            ref={uploadInput}
            type={'file'}
            onChange={async (event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = '';
              if (!files.length) return;

              setUploading(true);
              try {
                await upload(files, undefined, undefined, undefined, {
                  numberDuplicateNames: true,
                  skipChunking: true,
                });
                await revalidateResources();
              } catch {
                toast.error(t('operationFailed'));
              } finally {
                setUploading(false);
              }
            }}
          />
        </Flexbox>
      }
    >
      <PrivateCatalogue
        actions={canEdit ? (row) => <ManageDocumentActions key={row.id} row={row} /> : undefined}
        label={title}
      />
      {chunkOpen && (
        <Suspense>
          <ChunkDrawer />
        </Suspense>
      )}
    </LibrarySurface>
  );
};

export const PrivateLibraryPage = () => (
  <PersonalLibraryScope>
    <PrivateLibrary />
  </PersonalLibraryScope>
);
