'use client';

import { Empty, Markdown } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { PageHeader } from '@/features/NavHeader/PageHeader';
import { documentReaderStyles } from '@/features/SharedLegal/documentReaderStyles';
import { invalidateDocumentMutation } from '@/services/document/invalidation';
import { useDocumentStore } from '@/store/document';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/selectors';

import { LibraryItemHeader } from './LibraryItemHeader';
import { LibrarySurface } from './LibrarySurface';
import { scopedItemPath, spacesItemPath } from './paths';
import { PrivateItemLoading } from './PrivateLibrarySkeleton';
import { SpacesDocumentActions } from './SpacesPageActions';
import { SpacesPageHeader } from './SpacesPageHeader';
import { SpacesPageTitle } from './SpacesPageTitle';

const PageEditor = lazy(() =>
  import('@/features/PageEditor').then(({ PageEditor }) => ({ default: PageEditor })),
);
const PrivateFileDocument = lazy(() =>
  import('./PrivateFileDocument').then(({ PrivateFileDocument }) => ({
    default: PrivateFileDocument,
  })),
);

export const ManagedDocument = ({ canEdit, id }: { canEdit: boolean; id: string }) => {
  const { t } = useTranslation('file');
  const [, setParams] = useSearchParams();
  const { id: pathId, workspaceSlug } = useParams();
  const navigate = useNavigate();
  const userId = useUserStore(userProfileSelectors.userId);
  const isPage = id.startsWith('docs_');
  const itemPath = workspaceSlug
    ? scopedItemPath(isPage ? 'page' : 'file', id)
    : spacesItemPath(id);
  const { data, error, isLoading, mutate } = useDocumentStore((s) => s.useFetchDocumentDetail)(
    isPage ? id : undefined,
  );

  if (!isPage) return <PrivateFileDocument id={id} path={itemPath} />;
  if (isLoading && !data) return <PrivateItemLoading canEdit={canEdit} id={id} onRetry={mutate} />;

  const sharedEditor = data?.personalAccess === 'edit';
  if (data && canEdit && (sharedEditor || data.workspaceId || data.userId === userId)) {
    const isOwner = !!userId && data.userId === userId;
    const refresh = () =>
      void invalidateDocumentMutation({
        documentId: id,
        refreshDocumentEditor: false,
        refreshResources: true,
      });
    return (
      <Suspense fallback={<PrivateItemLoading canEdit={canEdit} id={id} />}>
        <PageEditor
          hideDocumentTitle
          pageId={id}
          rightPanel={!sharedEditor}
          syncPageAgentActiveState={!sharedEditor}
          title={data.title || data.filename || undefined}
          header={
            <SpacesPageHeader
              fileType={data.fileType}
              id={id}
              isCreator={isOwner && !data.createdByAgentId}
              isOwner={isOwner}
              path={itemPath}
              sharedEditor={sharedEditor}
              updatedAt={data.updatedAt}
            />
          }
          onEmojiChange={refresh}
          onSave={refresh}
          onTitleChange={refresh}
          onDelete={() =>
            pathId
              ? navigate('/spaces', { replace: true })
              : setParams((current) => {
                  const next = new URLSearchParams(current);
                  next.delete('item');
                  return next;
                })
          }
        />
      </Suspense>
    );
  }

  const title = data?.title || data?.filename || t('pageEditor.titlePlaceholder');
  return (
    <LibrarySurface
      header={
        data ? (
          <LibraryItemHeader
            title={<SpacesPageTitle title={title} />}
            updatedAt={data.updatedAt}
            favorite={{
              icon: typeof data.metadata?.emoji === 'string' ? data.metadata.emoji : undefined,
              path: itemPath,
              targetId: id,
              title,
              type: 'page',
            }}
            right={
              <SpacesDocumentActions
                fileType={data.fileType}
                id={id}
                path={itemPath}
                title={title}
              />
            }
          />
        ) : (
          <PageHeader />
        )
      }
    >
      <AsyncBoundary
        data={data}
        empty={<Empty description={t('libraries.privateDocumentMissing')} />}
        error={error}
        isEmpty={!data && !error}
        onRetry={mutate}
      >
        {data && (
          <article
            {...stylex.props(documentReaderStyles.article, documentReaderStyles.privateArticle)}
          >
            {!!error && <AsyncError error={error} variant="inline" onRetry={mutate} />}
            <Markdown>{data.content ?? ''}</Markdown>
          </article>
        )}
      </AsyncBoundary>
    </LibrarySurface>
  );
};
