import { Button, Flexbox } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { DocumentList } from '@/components/DocumentList';
import { ArticleSkeleton } from '@/components/Skeleton/Article';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { PageHeader } from '@/features/NavHeader/PageHeader';
import { WideScreenContainer } from '@/features/WideScreenContainer';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { usePermission } from '@/hooks/usePermission';
import type { RouteSkeletonProps } from '@/spa/router/routeMeta';
import { densityVars } from '@/styles/densityVars';

import { LibraryItemHeaderSkeleton } from './LibraryItemHeader';
import { LibrarySurface } from './LibrarySurface';
import { privateCatalogueLayout } from './privateCatalogueLayout';
import {
  getPrivateDocumentsListBreakpoint,
  privateDocumentActionColumn,
  privateDocumentColumns,
} from './privateDocumentColumns';

export const PrivateFileSkeleton = () => (
  <Flexbox aria-busy gap={12} height={'min(75vh, 900px)'}>
    <Flexbox
      horizontal
      align={'center'}
      gap={8}
      justify={'space-between'}
      paddingInline={16}
      style={{ minHeight: densityVars.headerHeight }}
    >
      <SkeletonBar height={14} width={48} />
      <SkeletonBar height={28} width={92} />
    </Flexbox>
    <SkeletonBar height={320} />
  </Flexbox>
);

const PrivateEditorSkeleton = ({ header }: { header: boolean }) => (
  <Flexbox aria-busy flex={1} height={'100%'} style={{ overflow: 'hidden' }}>
    {header && <LibraryItemHeaderSkeleton right={<SkeletonBar height={22} width={22} />} />}
    <WideScreenContainer>
      <Flexbox gap={12} paddingBlock={56} paddingInline={24}>
        <SkeletonBar height={38} width={'48%'} />
        <SkeletonBar height={16} width={'88%'} />
        <SkeletonBar height={16} width={'95%'} />
        <SkeletonBar height={16} width={'70%'} />
        <SkeletonBar height={16} width={'82%'} />
      </Flexbox>
    </WideScreenContainer>
  </Flexbox>
);

export const PrivateItemSkeleton = ({
  canEdit,
  chrome,
  id,
}: RouteSkeletonProps & { canEdit: boolean; id: string }) => {
  const isPage = id.startsWith('docs_');
  if (isPage && canEdit) return <PrivateEditorSkeleton header={chrome !== 'body'} />;

  return (
    <LibrarySurface
      main={chrome !== 'body'}
      header={
        chrome !== 'body' && (
          <LibraryItemHeaderSkeleton right={isPage && <SkeletonBar height={22} width={22} />} />
        )
      }
    >
      {isPage ? <PrivatePageSkeleton /> : <PrivateFileSkeleton />}
    </LibrarySurface>
  );
};

export const PrivateItemLoading = ({
  canEdit,
  chrome,
  id,
  onRetry,
}: RouteSkeletonProps & {
  canEdit: boolean;
  id: string;
  onRetry?: () => Promise<unknown>;
}) => {
  const { t } = useTranslation('file');
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, [attempt, id]);

  if (!slow) return <PrivateItemSkeleton canEdit={canEdit} chrome={chrome} id={id} />;

  return (
    <LibrarySurface main={chrome !== 'body'}>
      <Flexbox align="center" gap={12} paddingBlock={48}>
        <span role="status">{t('libraries.documentLoadingSlow')}</span>
        <Button
          onClick={() => {
            if (!onRetry) return window.location.reload();
            setSlow(false);
            setAttempt((count) => count + 1);
            void onRetry();
          }}
        >
          {t('retry', { ns: 'common' })}
        </Button>
      </Flexbox>
    </LibrarySurface>
  );
};

export const PrivatePageSkeleton = () => (
  <Flexbox aria-busy>
    <ArticleSkeleton rows={7} />
  </Flexbox>
);

export const PrivateLibrarySkeleton = ({ chrome }: RouteSkeletonProps) => {
  const { t } = useTranslation(['common', 'file']);
  const mobile = useIsMobileWeb();
  const { allowed: canEdit } = usePermission('edit_own_content');
  const [params] = useSearchParams();
  const item = params.get('item') ?? params.get('file');
  if (item) return <PrivateItemLoading canEdit={canEdit} chrome={chrome} id={item} key={item} />;

  const shared = params.get('view') === 'shared';
  const canManageDocuments = !shared && canEdit;
  const title = t('navigation.privateLibrary');
  const columns = Object.values(privateDocumentColumns)
    .filter(({ key }) => {
      if (key === 'owner' || key === 'permission') return shared;
      if (key === 'chunking' || key === 'embedding') return !shared;
      return true;
    })
    .map(({ titleKey, ...column }) => ({
      ...(column.key === 'actions' ? privateDocumentActionColumn(canManageDocuments) : column),
      render: () => null,
      title: t(titleKey, { ns: 'file' }),
    }));
  return (
    <LibrarySurface
      header={chrome !== 'body' && <PageHeader heading={title} />}
      main={chrome !== 'body'}
    >
      <Flexbox>
        <div {...stylex.props(privateCatalogueLayout.modeBar)}>
          <Flexbox horizontal align={'center'} gap={24} height={40}>
            <SkeletonBar height={14} width={78} />
            <SkeletonBar height={14} width={73} />
          </Flexbox>
          {!shared && (
            <Flexbox horizontal {...stylex.props(privateCatalogueLayout.actions)}>
              <div {...stylex.props(privateCatalogueLayout.createSkeleton)}>
                <SkeletonBar height={32} />
              </div>
              <div {...stylex.props(privateCatalogueLayout.uploadSkeleton)}>
                <SkeletonBar height={32} />
              </div>
            </Flexbox>
          )}
        </div>
        <Flexbox {...stylex.props(privateCatalogueLayout.panel)}>
          <div {...stylex.props(privateCatalogueLayout.toolbar)}>
            <SkeletonBar height={32} />
            <SkeletonBar height={32} />
          </div>
          <DocumentList
            loading
            columns={columns}
            compactAt={getPrivateDocumentsListBreakpoint(canManageDocuments)}
            empty={null}
            label={title}
            mobile={mobile}
            mobileMetadata={() => null}
          />
        </Flexbox>
      </Flexbox>
    </LibrarySurface>
  );
};
