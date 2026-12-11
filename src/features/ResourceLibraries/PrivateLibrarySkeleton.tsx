import { Flexbox } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { ArticleSkeleton } from '@/components/Skeleton/Article';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { NavHeader } from '@/features/NavHeader';
import { catalogueLayout } from '@/features/SharedLegal/catalogueLayout';
import { DocumentList } from '@/features/SharedLegal/DocumentList';
import { WideScreenContainer } from '@/features/WideScreenContainer';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { usePermission } from '@/hooks/usePermission';
import type { RouteSkeletonProps } from '@/spa/router/routeMeta';
import { densityVars } from '@/styles/densityVars';

import { LibrarySurface } from './LibrarySurface';

export const getPrivateDocumentsListBreakpoint = (canEdit: boolean) => (canEdit ? 960 : 760);

export const privateDocumentColumns = {
  title: { key: 'title', titleKey: 'docs.home.columns.title' },
  type: { key: 'identity', titleKey: 'libraries.documentType', width: 86 },
  updated: { key: 'date', titleKey: 'docs.home.columns.updatedAt', width: '15%' },
  chunking: {
    key: 'chunking',
    listSlot: 'extra',
    titleKey: 'libraries.chunkingStatus',
    width: 164,
  },
  embedding: {
    key: 'embedding',
    listSlot: 'extra',
    titleKey: 'libraries.embeddingStatus',
    width: 210,
  },
  actions: {
    key: 'actions',
    listSlot: 'actions',
    titleKey: 'libraries.actions',
    width: 160,
  },
} as const;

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
      <SkeletonBar height={14} width={'40%'} />
      <SkeletonBar height={28} width={92} />
    </Flexbox>
    <SkeletonBar height={320} />
  </Flexbox>
);

const PrivateEditorSkeleton = ({ header }: { header: boolean }) => (
  <Flexbox aria-busy flex={1} height={'100%'} style={{ overflow: 'hidden' }}>
    {header && (
      <NavHeader
        right={<SkeletonBar height={26} width={26} />}
        left={
          <Flexbox horizontal align={'center'} gap={10}>
            <SkeletonBar height={18} width={84} />
            <SkeletonBar height={16} width={112} />
          </Flexbox>
        }
      />
    )}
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
  const { t } = useTranslation('common');
  const isPage = id.startsWith('docs_');
  if (isPage && canEdit) return <PrivateEditorSkeleton header={chrome !== 'body'} />;

  return (
    <LibrarySurface
      header={chrome !== 'body'}
      right={<SkeletonBar height={16} width={88} />}
      title={t('navigation.privateLibrary')}
    >
      {isPage ? <PrivatePageSkeleton /> : <PrivateFileSkeleton />}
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
  if (item) return <PrivateItemSkeleton canEdit={canEdit} chrome={chrome} id={item} />;

  const title = t('navigation.privateLibrary');
  const columns = Object.values(privateDocumentColumns)
    .filter(({ key }) => key !== 'actions' || canEdit)
    .map(({ titleKey, ...column }) => ({
      ...column,
      render: () => null,
      title: t(titleKey, { ns: 'file' }),
    }));
  return (
    <LibrarySurface header={chrome !== 'body'} title={title}>
      <Flexbox gap={16}>
        <div {...stylex.props(catalogueLayout.toolbar)}>
          <Flexbox style={{ flex: '1 1 240px', maxWidth: 520, minWidth: 0 }}>
            <SkeletonBar height={32} />
          </Flexbox>
          <Flexbox horizontal gap={8}>
            <SkeletonBar height={32} width={92} />
            <SkeletonBar height={32} width={88} />
          </Flexbox>
        </div>
        <DocumentList
          loading
          columns={columns}
          compactAt={getPrivateDocumentsListBreakpoint(canEdit)}
          empty={null}
          label={title}
          mobile={mobile}
          mobileMetadata={() => null}
        />
      </Flexbox>
    </LibrarySurface>
  );
};
