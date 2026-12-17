'use client';

import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { PageHeader } from '@/features/NavHeader/PageHeader';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';

import { BackToCatalogue } from './BackToCatalogue';
import { Catalogue } from './Catalogue';
import { DocumentReader } from './DocumentReader';
import { DocumentReaderSkeleton } from './DocumentReaderSkeleton';

const styles = stylex.create({
  page: { backgroundColor: cssVar.colorBgContainer },
  reader: { display: 'flex', flexDirection: 'column', minHeight: 0, flex: '1', overflow: 'hidden' },
  scroll: {
    minHeight: 0,
    flex: '1',
    overflowY: 'auto',
    overflowX: 'hidden',
    scrollbarGutter: 'stable',
  },
});

const Document = ({ id }: { id: string }) => {
  const sync = legalDocumentActions.useFetchDetail(id);
  const document = useLegalDocumentStore(legalDocumentSelectors.detail(id));
  const isLoading = sync.isValidating || (!sync.isHydrated && !sync.error);
  return (
    <>
      {!document && !isLoading && !!sync.error && <PageHeader right={<BackToCatalogue />} />}
      <AsyncBoundary
        data={document}
        error={sync.error}
        isLoading={isLoading}
        loading={<DocumentReaderSkeleton />}
        onRetry={sync.revalidate}
      >
        {document && (
          <>
            {!!sync.error && (
              <AsyncError error={sync.error} variant={'inline'} onRetry={sync.revalidate} />
            )}
            <DocumentReader document={document} />
          </>
        )}
      </AsyncBoundary>
    </>
  );
};

// LAW-01 limits catalogue search to title and document number. Do not restore a search-mode switch or document-body search.
export const SharedLegalPage = () => {
  const { t } = useTranslation('file');
  const { lawId } = useParams<{ lawId: string }>();
  return (
    <Flexbox {...stylex.props(styles.page)} height={'100%'}>
      {!lawId && <PageHeader heading={t('sharedLegal.title')} />}
      {lawId ? (
        <div {...stylex.props(styles.reader)}>
          <Document id={lawId} key={lawId} />
        </div>
      ) : (
        <main {...stylex.props(styles.scroll)}>
          <Catalogue />
        </main>
      )}
    </Flexbox>
  );
};
