'use client';

import { Button, Flexbox, toast } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { FilePenLine, FileUp, Trash2 } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { PageHeader } from '@/features/NavHeader/PageHeader';
import { PRIVATE_RESOURCE_PATH } from '@/features/ResourceLibraries/paths';
import { useRegisterFilesHotkeys } from '@/hooks/useHotkeys';
import { usePermission } from '@/hooks/usePermission';
import { useFileStore } from '@/store/file';
import { revalidateResources } from '@/store/file/slices/resource/hooks';
import { pageActions } from '@/store/page';

import { LibrarySurface } from './LibrarySurface';
import { PrivateCatalogue } from './PrivateCatalogue';
import { privateCatalogueLayout } from './privateCatalogueLayout';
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
  useRegisterFilesHotkeys();
  const { t } = useTranslation(['common', 'file', 'setting']);
  const navigate = useNavigate();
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
  const trashLabel = t('tab.trash', { ns: 'setting' });

  const item = params.get('item');
  if (item)
    return (
      <Suspense fallback={<PrivateItemSkeleton canEdit={canEdit} id={item} />}>
        <ManagedDocument canEdit={canEdit} id={item} key={item} />
      </Suspense>
    );

  return (
    <LibrarySurface
      header={
        <PageHeader
          heading={title}
          right={
            <Button
              aria-label={trashLabel}
              icon={Trash2}
              title={trashLabel}
              variant="ghost"
              onClick={() => navigate('/settings/trash')}
            >
              <span {...stylex.props(privateCatalogueLayout.actionLabel)}>{trashLabel}</span>
            </Button>
          }
        />
      }
    >
      <PrivateCatalogue
        canEdit={canEdit}
        label={title}
        actions={
          <Flexbox horizontal {...stylex.props(privateCatalogueLayout.actions)}>
            <Button
              {...stylex.props(privateCatalogueLayout.actionButton)}
              aria-label={createPageLabel}
              disabled={!canCreate}
              icon={FilePenLine}
              loading={creating}
              title={createPageLabel}
              onClick={async () => {
                setCreating(true);
                try {
                  const title = t('pageList.untitled', { ns: 'file' });
                  const { createPageTemplate } = await import('./createPageTemplate');
                  const document = await pageActions.createPage({
                    ...createPageTemplate(title),
                    title,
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
              <span {...stylex.props(privateCatalogueLayout.actionLabel)}>{createPageLabel}</span>
            </Button>
            <Button
              {...stylex.props(privateCatalogueLayout.actionButton)}
              aria-label={uploadLabel}
              disabled={!canCreate}
              icon={FileUp}
              loading={uploading}
              title={uploadLabel}
              variant={'primary'}
              onClick={() => uploadInput.current?.click()}
            >
              <span {...stylex.props(privateCatalogueLayout.actionLabel)}>{uploadLabel}</span>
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
      />
      {chunkOpen && (
        <Suspense>
          <ChunkDrawer />
        </Suspense>
      )}
    </LibrarySurface>
  );
};

export const PrivateLibraryPage = () => {
  const { hash, search } = useLocation();
  const { workspaceSlug } = useParams();
  if (workspaceSlug)
    return <Navigate replace to={{ hash, pathname: PRIVATE_RESOURCE_PATH, search }} />;

  return <PrivateLibrary />;
};
