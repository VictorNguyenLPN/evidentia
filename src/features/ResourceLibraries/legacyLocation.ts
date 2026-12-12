import { driveCategory, fullPageId, scopedItemPath } from './paths';

/** Resolve saved Docs addresses before mounting any document loader. */
export const legacyDocumentLocation = (
  pathname: string,
  search: string,
  hash: string,
  workspaceSlug?: string,
) => {
  const prefix = workspaceSlug ? `/${workspaceSlug}` : '';
  const [root, section, item, ...rest] = pathname.slice(prefix.length).split('/').filter(Boolean);
  if (root !== 'resource' && root !== 'page') return;
  if (root === 'resource' && section === 'library') return;

  const query = new URLSearchParams(search);
  let path = '/spaces';
  const category = driveCategory(section === 'drive' ? item : (section ?? query.get('category')));
  if (category) query.set('type', category);
  query.delete('category');

  const raw =
    root === 'page' ? section : section === 'page' || section === 'file' ? item : undefined;
  let id = query.get('file');
  if (raw) {
    try {
      id = decodeURIComponent(raw);
    } catch {
      return;
    }
  }
  if (id) {
    const page = root === 'page' || section === 'page' || id.startsWith('docs_');
    const kind = page ? 'page' : 'file';
    if (page && (root === 'page' ? item : rest[0]) === 'permission')
      path = prefix + scopedItemPath('page', id) + '/permission';
    else if (workspaceSlug) path = prefix + scopedItemPath(kind, id);
    else query.set('item', page ? fullPageId(id) : id);
  }
  query.delete('file');

  return { hash, pathname: path, search: query.size ? `?${query}` : '' };
};
