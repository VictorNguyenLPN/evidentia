import { docsFilePath, docsPagePath, scopedItemPath } from '@/features/ResourceLibraries/paths';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';

/**
 * Route builders for resource surfaces that are reached outside the router's
 * own navigation (copied links, `window.open`, `window.location`).
 *
 * `useWorkspaceAwareNavigate` prefixes in-app navigation automatically, but
 * these hand-built URLs must carry the active workspace slug themselves or
 * they land in the personal scope, where a workspace library or page does not
 * resolve.
 */

export const pageItemPath = (pageId: string, workspace: boolean) =>
  workspace ? scopedItemPath('page', pageId) : docsPagePath(pageId);

export const buildPagePath = (pageId: string, activeWorkspaceSlug: string | null | undefined) =>
  buildWorkspaceAwarePath(pageItemPath(pageId, !!activeWorkspaceSlug), activeWorkspaceSlug);

/** Path that opens an uploaded file in Docs: `/spaces?item=<id>`. */
export const buildFilePath = (
  fileId: string,
  activeWorkspaceSlug: string | null | undefined,
): string =>
  buildWorkspaceAwarePath(
    activeWorkspaceSlug ? scopedItemPath('file', fileId) : docsFilePath(fileId),
    activeWorkspaceSlug,
  );
