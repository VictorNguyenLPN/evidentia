import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router';

import { SkeletonBar } from '@/components/Skeleton/Bar';
import { NavHeader } from '@/features/NavHeader';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { useLocalStorageState } from '@/hooks/useLocalStorageState';
import type { RouteSkeletonProps } from '@/spa/router/routeMeta';
import { useUserStore } from '@/store/user';
import { userProfileSelectors } from '@/store/user/slices/auth/selectors';
import { densityTokens } from '@/styles/density.stylex';
import { sx } from '@/styles/sx';

import {
  type LegalDisplayPreferences,
  normalizeLegalDisplay,
  readCatalogueQuery,
} from './catalogue';
import {
  catalogueLayout,
  EMBEDDING_DONUT_SIZE,
  getCatalogueGridStyle,
  legalDocumentColumns,
} from './catalogueLayout';
import { DocumentList } from './DocumentList';
import { DocumentReaderSkeleton } from './DocumentReaderSkeleton';

const styles = stylex.create({
  panel: {
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: cssVar.borderRadiusLG,
    borderStyle: 'solid',
    borderWidth: 1,
    boxSizing: 'border-box',
    minWidth: 0,
    padding: densityTokens['--lobe-density-card-padding'],
  },
});

export const CatalogueGridSkeleton = ({
  columns,
}: {
  columns: LegalDisplayPreferences['columns'];
}) => (
  <div aria-busy {...sx(catalogueLayout.grid, getCatalogueGridStyle(columns))}>
    {Array.from({ length: 4 }, (_, index) => (
      <Flexbox gap={10} key={index} {...stylex.props(styles.panel)}>
        <SkeletonBar height={14} width={'34%'} />
        <SkeletonBar height={18} width={'92%'} />
        <SkeletonBar height={16} width={'74%'} />
        <Flexbox flex={1} gap={8} justify={'flex-end'}>
          <SkeletonBar height={12} width={'85%'} />
          <SkeletonBar height={12} width={'68%'} />
          <SkeletonBar height={12} width={'76%'} />
        </Flexbox>
      </Flexbox>
    ))}
  </div>
);

export const CatalogueOverviewSkeleton = () => (
  <div aria-busy {...stylex.props(catalogueLayout.overview)}>
    <Flexbox gap={12} {...stylex.props(styles.panel)}>
      <SkeletonBar height={18} width={'44%'} />
      <Flexbox horizontal align={'center'} gap={16}>
        <SkeletonBar height={96} radius={'50%'} width={96} />
        <Flexbox flex={1} gap={8} style={{ minWidth: 0 }}>
          <SkeletonBar height={14} />
          <SkeletonBar height={14} width={'78%'} />
          <SkeletonBar height={14} width={'86%'} />
        </Flexbox>
      </Flexbox>
    </Flexbox>
    <Flexbox gap={12} {...stylex.props(styles.panel, catalogueLayout.embeddingPanel)}>
      <SkeletonBar height={18} width={'50%'} />
      <EmbeddingSummarySkeleton />
    </Flexbox>
  </div>
);

export const EmbeddingSummarySkeleton = () => (
  <div aria-busy {...stylex.props(catalogueLayout.embeddingBody)}>
    <SkeletonBar height={EMBEDDING_DONUT_SIZE} radius={'50%'} width={EMBEDDING_DONUT_SIZE} />
    <Flexbox gap={10}>
      <SkeletonBar height={16} width={'65%'} />
      <SkeletonBar height={12} width={'85%'} />
      <SkeletonBar height={6} />
      <SkeletonBar height={12} width={'72%'} />
      <SkeletonBar height={6} />
    </Flexbox>
  </div>
);

export const CatalogueResultsSkeleton = () => (
  <div aria-hidden {...stylex.props(catalogueLayout.result)}>
    <SkeletonBar height={18} width={155} />
  </div>
);

const CataloguePageSkeleton = ({ header }: { header: boolean }) => {
  const { t } = useTranslation('file');
  const [params] = useSearchParams();
  const mobile = useIsMobileWeb();
  const userId = useUserStore(userProfileSelectors.userId) ?? 'anonymous';
  const [savedDisplay] = useLocalStorageState<unknown>(`shared-legal-display:${userId}`, undefined);
  const display = normalizeLegalDisplay(savedDisplay);
  const grid = !mobile && readCatalogueQuery(params, display.view).view === 'grid';
  const title = t('sharedLegal.title');
  return (
    <Flexbox aria-busy height={'100%'} style={{ overflow: 'hidden' }}>
      {header && (
        <NavHeader
          left={<Flexbox style={{ marginInlineStart: 8 }}>{title}</Flexbox>}
          style={{ borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}` }}
        />
      )}
      <div {...stylex.props(catalogueLayout.root)}>
        <Flexbox gap={16}>
          {!mobile && <CatalogueOverviewSkeleton />}
          <div {...stylex.props(catalogueLayout.toolbar)}>
            <div {...stylex.props(catalogueLayout.search, mobile && catalogueLayout.searchMobile)}>
              <SkeletonBar height={32} />
            </div>
            <Flexbox horizontal gap={8} wrap={'wrap'}>
              {grid && <SkeletonBar height={32} width={96} />}
              <SkeletonBar height={32} width={mobile ? 74 : 144} />
            </Flexbox>
          </div>
          {!mobile && (
            <div {...stylex.props(catalogueLayout.filters)}>
              {[0, 1, 2].map((index) => (
                <Flexbox gap={6} key={index}>
                  <SkeletonBar height={12} width={'35%'} />
                  <SkeletonBar height={32} />
                </Flexbox>
              ))}
              <SkeletonBar height={32} width={'65%'} />
            </div>
          )}
        </Flexbox>
        <CatalogueResultsSkeleton />
        {grid ? (
          <CatalogueGridSkeleton columns={display.columns} />
        ) : (
          <DocumentList
            loading
            empty={null}
            label={title}
            mobile={mobile}
            mobileMetadata={() => null}
            columns={Object.values(legalDocumentColumns).map(({ titleKey, ...column }) => ({
              ...column,
              render: () => null,
              title: t(titleKey),
            }))}
          />
        )}
      </div>
    </Flexbox>
  );
};

export const SharedLegalSkeleton = ({ chrome }: RouteSkeletonProps) => {
  const { lawId } = useParams<{ lawId: string }>();
  return lawId ? (
    <DocumentReaderSkeleton header={chrome !== 'body'} />
  ) : (
    <CataloguePageSkeleton header={chrome !== 'body'} />
  );
};
