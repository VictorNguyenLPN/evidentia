'use client';

import { Flexbox, Segmented } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { PageHeader } from '@/features/NavHeader/PageHeader';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';
import { densityTokens } from '@/styles/density.stylex';

import { BackToCatalogue } from './BackToCatalogue';
import { Catalogue } from './Catalogue';
import { DocumentReader } from './DocumentReader';
import { DocumentReaderSkeleton } from './DocumentReaderSkeleton';
import { TextSearch } from './TextSearch';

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
  mode: {
    paddingBlockStart: densityTokens['--lobe-density-section-gap'],
    paddingInline: { default: 32, [media.md]: densityTokens['--lobe-density-section-gap'] },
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

export const SharedLegalPage = () => {
  const { t } = useTranslation('file');
  const { lawId } = useParams<{ lawId: string }>();
  const [params, setParams] = useSearchParams();
  const textMode = params.get('searchMode') === 'text';
  return (
    <Flexbox {...stylex.props(styles.page)} height={'100%'}>
      {!lawId && <PageHeader heading={t('sharedLegal.title')} />}
      {lawId ? (
        <div {...stylex.props(styles.reader)}>
          <Document id={lawId} key={lawId} />
        </div>
      ) : (
        <main {...stylex.props(styles.scroll)}>
          <div {...stylex.props(styles.mode)}>
            {/* <Segmented
              label={t('sharedLegal.searchMode')}
              value={textMode ? 'text' : 'metadata'}
              options={[
                { label: t('sharedLegal.metadataMode'), value: 'metadata' },
                { label: t('sharedLegal.textMode'), value: 'text' },
              ]}
              onChange={(mode) =>
                setParams((current) => {
                  const next = new URLSearchParams(current);
                  if (mode === 'text') next.set('searchMode', 'text');
                  else next.delete('searchMode');
                  return next;
                })
              }
            /> */}
          </div>
          {textMode ? <TextSearch /> : <Catalogue />}
        </main>
      )}
    </Flexbox>
  );
};
