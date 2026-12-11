'use client';

import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import {
  PRIVATE_RESOURCE_PATH,
  resolveResourceRoute,
  SHARED_LEGAL_PATH,
} from '@/features/ResourceHome/paths';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';
import { legalDocumentActions } from '@/store/legalDocument/action';
import { legalDocumentSelectors } from '@/store/legalDocument/selectors';
import { useLegalDocumentStore } from '@/store/legalDocument/store';

import { PersonalLibraryScope } from './LibrarySurface';
import { OverviewLayout, OverviewRowsSkeleton } from './OverviewLayout';
import { usePrivateDocuments } from './usePrivateDocuments';

const styles = stylex.create({
  row: { color: cssVar.colorTextSecondary, overflowWrap: 'anywhere' },
});

const Overview = () => {
  const { t } = useTranslation('file');
  const publicSync = legalDocumentActions.useFetchList();
  const laws = useLegalDocumentStore(legalDocumentSelectors.list);
  const { documents, error, isLoading, revalidate } = usePrivateDocuments('', 3);

  return (
    <OverviewLayout
      privateDocuments={
        <>
          {!!error && <AsyncError error={error} variant={'inline'} onRetry={revalidate} />}
          {isLoading && <OverviewRowsSkeleton />}
          {documents?.slice(0, 3).map((row) => (
            <WorkspaceLink
              escape
              key={row.id}
              to={`${PRIVATE_RESOURCE_PATH}?item=${encodeURIComponent(row.sourceType === 'file' ? (row.fileId ?? row.id) : row.id)}`}
              {...stylex.props(styles.row)}
            >
              {row.name}
            </WorkspaceLink>
          ))}
          {documents?.length === 0 && (
            <span {...stylex.props(styles.row)}>{t('libraries.privateEmpty')}</span>
          )}
        </>
      }
      publicDocuments={
        <>
          {!!publicSync.error && (
            <AsyncError
              error={publicSync.error}
              variant={'inline'}
              onRetry={publicSync.revalidate}
            />
          )}
          {!laws && !publicSync.error && <OverviewRowsSkeleton />}
          {laws?.slice(0, 3).map((law) => (
            <WorkspaceLink
              key={law.id}
              to={`${SHARED_LEGAL_PATH}/${encodeURIComponent(law.id)}`}
              {...stylex.props(styles.row)}
            >
              {law.title}
            </WorkspaceLink>
          ))}
          {laws?.length === 0 && (
            <span {...stylex.props(styles.row)}>{t('sharedLegal.empty')}</span>
          )}
        </>
      }
    />
  );
};

export const ResourceOverviewPage = () => {
  const { pathname, search } = useLocation();
  const { workspaceSlug } = useParams();
  const view = resolveResourceRoute(pathname, new URLSearchParams(search));

  // Old index links with file, category or Works parameters still open their original view.
  if (view.kind === 'redirect')
    return <Navigate replace to={buildWorkspaceAwarePath(view.to, workspaceSlug)} />;

  return (
    <PersonalLibraryScope>
      <Overview />
    </PersonalLibraryScope>
  );
};
