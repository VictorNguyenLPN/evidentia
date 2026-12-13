import type { FavoriteType } from '@lobechat/types';
import { createPath, parsePath } from 'react-router';

import { legacyDocumentLocation } from '@/features/ResourceLibraries/legacyLocation';
import { docsFilePath, docsPagePath, scopedItemPath } from '@/features/ResourceLibraries/paths';

/**
 * The in-app path a favorite stores: the location without the workspace slug,
 * so the client can add whichever workspace prefix is active when it
 * navigates (`useWorkspaceAwareNavigate` / `WorkspaceLink`).
 */
export const toFavoritePath = (pathname: string, workspaceSlug: string | null): string => {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (!workspaceSlug) return path;

  const prefix = `/${workspaceSlug}`;
  if (path === prefix) return '/';
  return path.startsWith(`${prefix}/`) ? path.slice(prefix.length) : path;
};

/** Favorites store a workspace-relative path. Translate old bookmarks when reading them. */
export const favoriteNavigationPath = (
  favorite: { path: string; targetId: string; type: FavoriteType },
  workspaceSlug: string | null,
): string => {
  const saved = parsePath(favorite.path);
  const pathname = toFavoritePath(saved.pathname || '/', workspaceSlug);
  if (/^\/(?:spaces\/libraries|resource\/library)(?:\/|$)/.test(pathname)) {
    if (favorite.type === 'page' || favorite.type === 'file') {
      const kind = favorite.type;
      const path = workspaceSlug
        ? scopedItemPath(kind, favorite.targetId)
        : (kind === 'page' ? docsPagePath : docsFilePath)(favorite.targetId);
      const { pathname: itemPath, search } = parsePath(path);
      const query = new URLSearchParams(saved.search);
      query.delete('file');
      new URLSearchParams(search).forEach((value, key) => query.set(key, value));
      return createPath({ hash: saved.hash, pathname: itemPath, search: query.toString() });
    }
    return '/spaces';
  }
  const legacy = legacyDocumentLocation(
    (workspaceSlug ? '/' + workspaceSlug : '') + pathname,
    saved.search || '',
    saved.hash || '',
    workspaceSlug ?? undefined,
  );
  return legacy
    ? createPath({ ...legacy, pathname: toFavoritePath(legacy.pathname, workspaceSlug) })
    : favorite.path;
};
