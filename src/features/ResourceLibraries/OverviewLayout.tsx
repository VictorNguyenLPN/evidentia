import { Flexbox, Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { LockIcon, ScaleIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { SkeletonBar } from '@/components/Skeleton/Bar';
import { PRIVATE_RESOURCE_PATH, SHARED_LEGAL_PATH } from '@/features/ResourceHome/paths';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import type { RouteSkeletonProps } from '@/spa/router/routeMeta';
import { densityTokens } from '@/styles/density.stylex';

import { LibrarySurface } from './LibrarySurface';

const styles = stylex.create({
  cards: {
    display: 'grid',
    gap: densityTokens['--lobe-density-section-gap'],
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
  },
  card: {
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: cssVar.borderRadiusLG,
    borderStyle: 'solid',
    borderWidth: 1,
    minWidth: 0,
    padding: densityTokens['--lobe-density-card-padding'],
  },
  header: { color: cssVar.colorText, fontSize: 16, fontWeight: 600, margin: 0 },
  description: { color: cssVar.colorTextSecondary, margin: 0 },
});

export const OverviewLayout = ({
  header,
  privateDocuments,
  publicDocuments,
}: {
  header?: boolean;
  privateDocuments: ReactNode;
  publicDocuments: ReactNode;
}) => {
  const { t } = useTranslation(['common', 'file']);

  return (
    <LibrarySurface header={header} title={t('navigation.resources')}>
      <div {...stylex.props(styles.cards)}>
        {[
          {
            description: t('libraries.publicDescription', { ns: 'file' }),
            documents: publicDocuments,
            icon: ScaleIcon,
            label: t('navigation.sharedLegal'),
            path: SHARED_LEGAL_PATH,
          },
          {
            description: t('libraries.privateDescription', { ns: 'file' }),
            documents: privateDocuments,
            escape: true,
            icon: LockIcon,
            label: t('navigation.privateLibrary'),
            path: PRIVATE_RESOURCE_PATH,
          },
        ].map(({ description, documents, escape, icon, label, path }) => (
          <section key={path} {...stylex.props(styles.card)}>
            <Flexbox gap={12}>
              <h2 {...stylex.props(styles.header)}>
                <WorkspaceLink escape={escape} to={path}>
                  <Flexbox horizontal align={'center'} gap={8}>
                    <Icon icon={icon} /> {label}
                  </Flexbox>
                </WorkspaceLink>
              </h2>
              <p {...stylex.props(styles.description)}>{description}</p>
              {documents}
            </Flexbox>
          </section>
        ))}
      </div>
    </LibrarySurface>
  );
};

export const OverviewRowsSkeleton = () => (
  <Flexbox aria-busy gap={12}>
    <SkeletonBar height={20} width={'80%'} />
    <SkeletonBar height={20} width={'64%'} />
    <SkeletonBar height={20} width={'72%'} />
  </Flexbox>
);

export const ResourceOverviewSkeleton = ({ chrome }: RouteSkeletonProps) => (
  <OverviewLayout
    header={chrome !== 'body'}
    privateDocuments={<OverviewRowsSkeleton />}
    publicDocuments={<OverviewRowsSkeleton />}
  />
);
