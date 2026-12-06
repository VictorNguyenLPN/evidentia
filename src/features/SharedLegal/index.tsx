'use client';

import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';

import { AsyncBoundary } from '@/components/AsyncBoundary';
import { AsyncError } from '@/components/AsyncError';
import { NavHeader } from '@/features/NavHeader';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';

import { Catalogue } from './Catalogue';
import { DocumentReader, LEGAL_SCROLL_ID } from './DocumentReader';

const styles = stylex.create({
  page: { backgroundColor: cssVar.colorBgContainer },
  scroll: {
    minHeight: 0,
    flex: '1',
    overflowY: 'auto',
    overflowX: 'hidden',
  },
});

const Document = ({ id }: { id: string }) => {
  const sync = legalDocumentActions.useFetchDetail(id);
  const document = useLegalDocumentStore(legalDocumentSelectors.detail(id));
  const navigate = useWorkspaceAwareNavigate();
  const { search } = useLocation();
  return (
    <AsyncBoundary
      data={document}
      error={sync.error}
      isLoading={sync.isValidating || (!sync.isHydrated && !sync.error)}
      onRetry={sync.revalidate}
    >
      {document && (
        <>
          {!!sync.error && (
            <AsyncError error={sync.error} variant={'inline'} onRetry={sync.revalidate} />
          )}
          <DocumentReader document={document} onBack={() => navigate(`/resource/laws${search}`)} />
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
      <NavHeader
        left={<Flexbox style={{ marginLeft: 8 }}>{t('sharedLegal.title')}</Flexbox>}
        style={{ borderBottom: `1px solid ${cssVar.colorBorderSecondary}` }}
      />
      <div {...stylex.props(styles.scroll)} id={LEGAL_SCROLL_ID}>
        {lawId ? <Document id={lawId} key={lawId} /> : <Catalogue />}
      </div>
    </Flexbox>
  );
};
