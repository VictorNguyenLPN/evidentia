'use client';

import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { NavHeader } from '@/features/NavHeader';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';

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
  return (
    <AsyncBoundary
      data={document}
      error={sync.error}
      isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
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
  );
};

export const SharedLegalPage = () => {
  const { t } = useTranslation('file');
  const { lawId } = useParams<{ lawId: string }>();
  return (
    <Flexbox {...stylex.props(styles.page)} height={'100%'}>
      {!lawId && (
        <NavHeader
          left={<Flexbox style={{ marginLeft: 8 }}>{t('sharedLegal.title')}</Flexbox>}
          style={{ borderBottom: `1px solid ${cssVar.colorBorderSecondary}` }}
        />
      )}
      <div {...stylex.props(lawId ? styles.reader : styles.scroll)}>
        {lawId ? <Document id={lawId} key={lawId} /> : <Catalogue />}
      </div>
    </Flexbox>
  );
};
