'use client';

import { Empty, Flexbox, Markdown } from '@lobehub/ui';
import { useTranslation } from 'react-i18next';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { FileDocumentPreview } from '@/features/FileViewer/FileDocumentPreview';
import { useDocumentStore } from '@/store/document';

import { PrivateFileSkeleton, PrivatePageSkeleton } from './PrivateLibrarySkeleton';

const PrivatePageDocument = ({ id }: { id: string }) => {
  const { t } = useTranslation('file');
  const { data, error, isLoading, mutate } = useDocumentStore((s) => s.useFetchDocumentDetail)(id);
  return (
    <AsyncBoundary
      data={data}
      empty={<Empty description={t('libraries.privateDocumentMissing')} />}
      error={error}
      isEmpty={!data && !error && !isLoading}
      isLoading={isLoading}
      loading={<PrivatePageSkeleton />}
      onRetry={mutate}
    >
      {data && (
        <Flexbox gap={16}>
          {!!error && <AsyncError error={error} variant={'inline'} onRetry={mutate} />}
          <h1>{data.title || data.filename}</h1>
          <Markdown>{data.content ?? ''}</Markdown>
        </Flexbox>
      )}
    </AsyncBoundary>
  );
};

export const PrivateDocument = ({ id }: { id: string }) =>
  id.startsWith('docs_') ? (
    <PrivatePageDocument id={id} />
  ) : (
    <Flexbox height={'min(75vh, 900px)'}>
      <FileDocumentPreview fileId={id} loading={<PrivateFileSkeleton />} />
    </Flexbox>
  );
