import { buildPagePath } from '@/features/ResourceManager/utils/resourcePath';

export const buildDocumentModalUrl = (
  appOrigin: string,
  documentId: string,
  activeWorkspaceSlug?: string | null,
) => {
  const path = buildPagePath(documentId, activeWorkspaceSlug);
  return `${appOrigin}${path}`;
};
