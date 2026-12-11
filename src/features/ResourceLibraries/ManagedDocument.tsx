'use client';

import { Empty } from '@lobehub/ui';
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { Header } from '@/features/PageEditor/Header';
import { invalidateDocumentMutation } from '@/services/document/invalidation';
import { useDocumentStore } from '@/store/document';

import { LibrarySurface } from './LibrarySurface';
import { PrivateItemSkeleton } from './PrivateLibrarySkeleton';

const PageEditor = lazy(() =>
  import('@/features/PageEditor').then(({ PageEditor }) => ({ default: PageEditor })),
);
const PrivateDocument = lazy(() =>
  import('./PrivateDocument').then(({ PrivateDocument }) => ({ default: PrivateDocument })),
);

export const ManagedDocument = ({ canEdit, id }: { canEdit: boolean; id: string }) => {
  const { t } = useTranslation(['common', 'file']);
  const [params, setParams] = useSearchParams();
  const list = new URLSearchParams(params);
  list.delete('item');
  const backLabel = t('libraries.backToList', { ns: 'file' });
  const editingPage = canEdit && id.startsWith('docs_');
  const { data, error, isLoading, mutate } = useDocumentStore((s) => s.useFetchDocumentDetail)(
    editingPage ? id : undefined,
  );

  if (editingPage && isLoading && !data) return <PrivateItemSkeleton canEdit={canEdit} id={id} />;

  if (data && editingPage) {
    const refresh = () =>
      void invalidateDocumentMutation({
        documentId: id,
        refreshDocumentEditor: false,
        refreshResources: true,
      });
    return (
      <PageEditor
        header={<Header backLabel={backLabel} />}
        pageId={id}
        title={data.title || data.filename || undefined}
        onBack={() => setParams(list)}
        onEmojiChange={refresh}
        onSave={refresh}
        onTitleChange={refresh}
      />
    );
  }

  return (
    <LibrarySurface
      right={<Link to={{ search: list.toString() }}>{backLabel}</Link>}
      title={t('navigation.privateLibrary')}
    >
      {editingPage ? (
        <AsyncBoundary
          data={data}
          empty={<Empty description={t('libraries.privateDocumentMissing', { ns: 'file' })} />}
          error={error}
          isEmpty={!error && !isLoading}
          onRetry={mutate}
        >
          {null}
        </AsyncBoundary>
      ) : (
        <PrivateDocument id={id} />
      )}
    </LibrarySurface>
  );
};
