import {
  docsFilePath,
  driveCategoryPath,
  PRIVATE_RESOURCE_PATH,
} from '@/features/ResourceLibraries/paths';
import { parseWorkGalleryKey, type WorkGalleryKey } from '@/features/WorkGallery/constants';
import { FilesTabs } from '@/types/files';
import { getIdFromIdentifier } from '@/utils/identifier';

/**
 * Paths for the Docs views. Workspace
 * navigation adds the prefix where needed.
 */
export {
  docsFilePath,
  docsPagePath,
  driveCategoryPath,
  PRIVATE_RESOURCE_PATH,
  SHARED_LEGAL_PATH,
  spacesItemPath,
} from '@/features/ResourceLibraries/paths';

export const RESOURCE_HOME_PATH = PRIVATE_RESOURCE_PATH;
export const DRIVE_PATH = PRIVATE_RESOURCE_PATH;
/** The cloud sandbox's drives (public / personal) and their usage. */
export const SANDBOX_STORAGE_PATH = '/resource/sandbox-storage';
/**
 * The sandbox storage page opened on its space analysis and cleanup, for a
 * drive over its quota: where every refusal of a write points.
 */
export const SANDBOX_STORAGE_CLEANUP_PATH = `${SANDBOX_STORAGE_PATH}?view=cleanup`;
export const WORKS_PATH = '/resource/works';

/** Path segment → drive category: /resource/drive/documents, /resource/drive/images, … */
export const DRIVE_CATEGORY_BY_SEGMENT: Record<string, FilesTabs> = {
  audios: FilesTabs.Audios,
  documents: FilesTabs.Documents,
  files: FilesTabs.Files,
  images: FilesTabs.Images,
  videos: FilesTabs.Videos,
  websites: FilesTabs.Websites,
};

export type ResourceRouteView =
  | { category: FilesTabs; kind: 'drive' }
  | { kind: 'home' }
  | { galleryKey: WorkGalleryKey; kind: 'works' }
  /** A page or file opened over the Docs home; `id` is the full row id. */
  | { id: string; kind: 'file' | 'page' }
  | { kind: 'redirect'; to: string };

/** The segments after `/resource`, ignoring a workspace prefix and trailing slash. */
const resourceSegments = (pathname: string): string[] | null => {
  const match = pathname.match(/\/resource(?:\/(.*))?$/);
  if (!match) return null;
  return match[1] ? match[1].split('/').filter(Boolean) : [];
};

/** Where a pre-Docs URL (`/resource/<category>`, `?category=`, `?works=`) now lives. */
const legacyRedirect = (segments: string[], searchParams: URLSearchParams): string | null => {
  const legacyWorksKey = parseWorkGalleryKey(searchParams.get('works'));
  if (legacyWorksKey && segments[0] !== 'works') {
    return legacyWorksKey === 'all' ? WORKS_PATH : `${WORKS_PATH}?works=${legacyWorksKey}`;
  }

  // The Docs home opened items as `/resource?file=<id>` before they had paths.
  const legacyFile = searchParams.get('file');
  if (legacyFile && segments.length === 0) return docsFilePath(legacyFile);

  const legacyCategory = searchParams.get('category');
  if (legacyCategory && segments.length === 0) {
    return driveCategoryPath(legacyCategory as FilesTabs);
  }

  if (segments.length !== 1) return null;
  const [segment] = segments;
  if (segment === 'all') return DRIVE_PATH;
  if (DRIVE_CATEGORY_BY_SEGMENT[segment])
    return driveCategoryPath(DRIVE_CATEGORY_BY_SEGMENT[segment]);

  return null;
};

/** Resolve what the Docs home route renders for a URL. */
export const resolveResourceRoute = (
  pathname: string,
  searchParams: URLSearchParams,
): ResourceRouteView => {
  const segments = resourceSegments(pathname) ?? [];

  const redirect = legacyRedirect(segments, searchParams);
  if (redirect) return { kind: 'redirect', to: redirect };

  const [section, sub, ...rest] = segments;

  if (section === 'page' && !sub) return { kind: 'home' };

  if (section === 'works' && !sub) {
    return { galleryKey: parseWorkGalleryKey(searchParams.get('works')) ?? 'all', kind: 'works' };
  }

  if ((section === 'page' || section === 'file') && sub && rest.length === 0) {
    const id = decodeURIComponent(sub);
    return { id: section === 'page' ? getIdFromIdentifier(id, 'docs') : id, kind: section };
  }

  if (section === 'drive' && rest.length === 0) {
    if (!sub) return { category: FilesTabs.All, kind: 'drive' };
    const category = DRIVE_CATEGORY_BY_SEGMENT[sub];
    return category ? { category, kind: 'drive' } : { kind: 'redirect', to: DRIVE_PATH };
  }

  return { kind: 'redirect', to: RESOURCE_HOME_PATH };
};
