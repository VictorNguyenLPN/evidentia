import { usePublishDynamicRouteMeta } from '@/features/RouteMeta/usePublishDynamicRouteMeta';
import type { DynamicRouteMetaProps, RouteMetaParams } from '@/spa/router/routeMeta';
import { documentSelectors, useFileStore } from '@/store/file';
import { pageSelectors, usePageStore } from '@/store/page';
import { getIdFromIdentifier } from '@/utils/identifier';

/**
 * The title of a page or file opened in Docs. Reads the stores the opened view
 * already fills (the document replica, the sidebar's page rows, the file
 * detail replica), so resolving it adds no request.
 */
const useResourceItemTitle = (itemId: string | undefined): string | undefined => {
  const documentTitle = useFileStore((s) => documentSelectors.getDocumentById(itemId)(s)?.title);
  const pageTitle = usePageStore((s) => pageSelectors.getDocumentById(itemId)(s)?.title);
  const fileName = useFileStore((s) => (itemId ? s.fileDetailMap[itemId]?.file?.name : undefined));

  return documentTitle || pageTitle || fileName || undefined;
};

/** A page or file opened over the Docs home: `/resource/{page,file}/:id`. */
export const useDocsItemTitle = (params: RouteMetaParams): string | undefined =>
  // Page paths drop the `docs_` prefix; file paths carry the full id.
  useResourceItemTitle(params.id ? getIdFromIdentifier(params.id, 'docs') : undefined);

export const DocsItemDynamicMeta = ({ onResolve, params }: DynamicRouteMetaProps) => {
  usePublishDynamicRouteMeta({ title: useDocsItemTitle(params) }, onResolve);

  return null;
};
